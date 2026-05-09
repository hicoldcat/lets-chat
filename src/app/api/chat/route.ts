import {
  getModels,
  streamSimple,
  type Api,
  type AssistantMessage,
  type Context,
  type KnownProvider,
  type Message,
  type Model,
  type Usage,
} from "@earendil-works/pi-ai";

import { isCustomProviderId, isProviderId, type CustomProviderId, type ProviderId } from "@/lib/providers";

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type ChatRequestPayload = {
  provider?: string;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  messages?: ChatMessage[];
  deepThinking?: boolean;
};

const EMPTY_USAGE: Usage = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    total: 0,
  },
};

function cloneUsage() {
  return {
    ...EMPTY_USAGE,
    cost: { ...EMPTY_USAGE.cost },
  };
}

function createCustomModel(provider: CustomProviderId, modelId: string, baseUrl: string): Model<"openai-completions" | "anthropic-messages"> {
  const isAnthropic = provider === "custom-anthropic";

  return {
    id: modelId,
    name: modelId,
    api: isAnthropic ? "anthropic-messages" : "openai-completions",
    provider,
    baseUrl,
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128000,
    maxTokens: 32000,
    ...(isAnthropic
      ? {}
      : {
        compat: {
          supportsDeveloperRole: false,
          supportsReasoningEffort: false,
          supportsStore: false,
        },
      }),
  };
}

function resolveModel(provider: ProviderId, modelId: string, baseUrl?: string) {
  const normalizedBaseUrl = baseUrl?.trim();
  if (isCustomProviderId(provider)) {
    return normalizedBaseUrl ? createCustomModel(provider, modelId, normalizedBaseUrl) : null;
  }

  const model = getModels(provider as KnownProvider).find((item) => item.id === modelId) as Model<Api> | undefined;
  if (!model) {
    return null;
  }

  return normalizedBaseUrl ? { ...model, baseUrl: normalizedBaseUrl } : model;
}

function createAssistantHistoryMessage(message: ChatMessage, model: Model<Api>): AssistantMessage {
  return {
    role: "assistant",
    content: [{ type: "text", text: message.content }],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: cloneUsage(),
    stopReason: "stop",
    timestamp: Date.now(),
  };
}

function buildContext(messages: ChatMessage[], model: Model<Api>): Context {
  const systemPrompt = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content.trim())
    .filter(Boolean)
    .join("\n\n");

  const contextMessages: Message[] = messages
    .filter((message) => message.role !== "system")
    .map((message) => {
      if (message.role === "assistant") {
        return createAssistantHistoryMessage(message, model);
      }

      return {
        role: "user",
        content: message.content,
        timestamp: Date.now(),
      };
    });

  return {
    ...(systemPrompt ? { systemPrompt } : {}),
    messages: contextMessages,
  };
}

function createPiOptions(apiKey: string, deepThinking: boolean) {
  return {
    apiKey,
    ...(deepThinking ? { reasoning: "high" as const } : {}),
  };
}

function toSseEvent(text: string) {
  const lines = text.split("\n");
  return `${lines.map((line) => `data: ${line}`).join("\n")}\n\n`;
}

async function streamChatResponse(model: Model<Api>, context: Context, apiKey: string, includeReasoning: boolean) {
  const encoder = new TextEncoder();
  const eventStream = streamSimple(model, context, createPiOptions(apiKey, includeReasoning));

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let thinkingOpened = false;
      let streamClosed = false;

      const closeThinking = () => {
        if (thinkingOpened) {
          controller.enqueue(encoder.encode(toSseEvent("</think>")));
          thinkingOpened = false;
        }
      };

      const closeWithError = (message: string) => {
        closeThinking();
        controller.enqueue(encoder.encode(toSseEvent(`请求失败：${message}`)));
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
        streamClosed = true;
      };

      try {
        for await (const event of eventStream) {
          if (event.type === "thinking_delta" && includeReasoning && event.delta) {
            if (!thinkingOpened) {
              controller.enqueue(encoder.encode(toSseEvent("<think>")));
              thinkingOpened = true;
            }
            controller.enqueue(encoder.encode(toSseEvent(event.delta)));
            continue;
          }

          if (event.type === "text_delta" && event.delta) {
            if (thinkingOpened) {
              controller.enqueue(encoder.encode(toSseEvent("</think>")));
              thinkingOpened = false;
            }
            controller.enqueue(encoder.encode(toSseEvent(event.delta)));
            continue;
          }

          if (event.type === "error") {
            const message = event.error.errorMessage || "模型请求失败";
            closeWithError(message);
            return;
          }
        }
      } catch (error) {
        const message = error instanceof Error && error.message ? error.message : "模型请求失败";
        closeWithError(message);
        return;
      } finally {
        if (!streamClosed) {
          closeThinking();
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
          streamClosed = true;
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    },
  });
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as ChatRequestPayload;
    const provider = payload.provider || "openai";
    const apiKey = payload.apiKey?.trim();
    const modelId = payload.model?.trim();
    const messages = payload.messages;
    const deepThinking = Boolean(payload.deepThinking);

    if (!isProviderId(provider)) {
      return Response.json({ error: "不支持的模型供应商" }, { status: 400 });
    }

    if (!apiKey || !modelId || !Array.isArray(messages) || messages.length === 0) {
      return Response.json({ error: "参数不完整，请检查 API Key、模型和消息内容" }, { status: 400 });
    }

    const model = resolveModel(provider, modelId, payload.baseUrl);
    if (!model) {
      return Response.json({ error: "当前供应商不支持所选模型" }, { status: 400 });
    }

    const context = buildContext(messages, model);
    return streamChatResponse(model, context, apiKey, deepThinking);
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : "服务器处理请求失败";
    return Response.json({ error: message }, { status: 500 });
  }
}
