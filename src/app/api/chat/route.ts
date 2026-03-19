import { buildProviderHeaders, getProviderConfig, joinBaseUrl, type ProviderId } from "@/lib/providers";

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type ChatRequestPayload = {
  provider?: ProviderId;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  messages?: ChatMessage[];
  stream?: boolean;
  deepThinking?: boolean;
  smartSearch?: boolean;
};

type UpstreamResponse = {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
      reasoning_content?: string;
      reasoning?: string;
    };
  }>;
  error?: {
    message?: string;
  };
};

type UpstreamStreamDelta = {
  choices?: Array<{
    delta?: {
      content?: string | Array<{ type?: string; text?: string }>;
      reasoning_content?: string;
      reasoning?: string;
    };
  }>;
};

function extractContentFromArray(content?: string | Array<{ type?: string; text?: string }>) {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .filter((part) => part.type === "text" && typeof part.text === "string")
      .map((part) => part.text)
      .join("\n");
  }

  return "";
}

function buildUpstreamPayload(payload: {
  provider: ProviderId;
  model: string;
  messages: ChatMessage[];
  stream: boolean;
  deepThinking: boolean;
}) {
  // Provider decides which "thinking" parameter name should be used.
  const providerConfig = getProviderConfig(payload.provider);

  const body: Record<string, unknown> = {
    model: payload.model,
    messages: payload.messages,
    stream: payload.stream,
  };

  if (providerConfig.supportsThinkingFlag === "enable_thinking") {
    body.enable_thinking = payload.deepThinking;
  } else if (payload.deepThinking) {
    body.reasoning_effort = "high";
  }

  return body;
}

async function streamChatResponse(upstream: Response, includeReasoning: boolean) {
  if (!upstream.body) {
    return Response.json({ error: "模型未返回可读流" }, { status: 502 });
  }

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  // Convert provider SSE JSON deltas into plain text stream consumed by frontend.
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstream.body?.getReader();
      if (!reader) {
        controller.close();
        return;
      }

      let pending = "";
      let thinkingOpened = false;

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) {
            break;
          }

          pending += decoder.decode(value, { stream: true });
          const lines = pending.split("\n");
          pending = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) {
              continue;
            }

            const data = line.slice(5).trim();
            if (!data || data === "[DONE]") {
              continue;
            }

            try {
              const json = JSON.parse(data) as UpstreamStreamDelta;
              const deltaContent = extractContentFromArray(json.choices?.[0]?.delta?.content);
              const deltaReasoning =
                json.choices?.[0]?.delta?.reasoning_content ||
                json.choices?.[0]?.delta?.reasoning ||
                "";

              // Keep one continuous think block in streaming mode.
              if (includeReasoning && deltaReasoning) {
                if (!thinkingOpened) {
                  controller.enqueue(encoder.encode("<think>"));
                  thinkingOpened = true;
                }
                controller.enqueue(encoder.encode(deltaReasoning));
              }

              if (deltaContent) {
                if (thinkingOpened) {
                  controller.enqueue(encoder.encode("</think>"));
                  thinkingOpened = false;
                }
                controller.enqueue(encoder.encode(deltaContent));
              }
            } catch {
              continue;
            }
          }
        }
      } finally {
        if (thinkingOpened) {
          controller.enqueue(encoder.encode("</think>"));
        }
        controller.close();
        reader.releaseLock();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as ChatRequestPayload;
    const provider = payload.provider || "openai";
    const apiKey = payload.apiKey?.trim();
    const model = payload.model?.trim();
    const baseUrl = payload.baseUrl?.trim();
    const messages = payload.messages;
    const stream = Boolean(payload.stream);
    const deepThinking = Boolean(payload.deepThinking);
    const smartSearch = Boolean(payload.smartSearch);
    // Resolve endpoint strategy based on selected provider.
    const providerConfig = getProviderConfig(provider);

    if (!apiKey || !model || !baseUrl || !Array.isArray(messages) || messages.length === 0) {
      return Response.json({ error: "参数不完整，请检查 API Key、模型和消息内容" }, { status: 400 });
    }

    if (smartSearch) {
      return Response.json({ error: "当前供应商在本聊天模式下未适配智能搜索参数" }, { status: 400 });
    }

    const endpoint = joinBaseUrl(baseUrl, providerConfig.chatPath);

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...buildProviderHeaders(provider, apiKey),
      },
      body: JSON.stringify(
        buildUpstreamPayload({
          provider,
          model,
          messages: messages.map((message) => ({ role: message.role, content: message.content })),
          stream,
          deepThinking,
        }),
      ),
    });

    if (!upstream.ok) {
      try {
        const errorData = (await upstream.json()) as UpstreamResponse;
        const errorMessage = errorData.error?.message || "模型请求失败";
        return Response.json({ error: errorMessage }, { status: upstream.status });
      } catch {
        return Response.json({ error: "模型请求失败" }, { status: upstream.status });
      }
    }

    if (stream) {
      return streamChatResponse(upstream, deepThinking);
    }

    const data = (await upstream.json()) as UpstreamResponse;
    const content = extractContentFromArray(data.choices?.[0]?.message?.content);
    const reasoning = data.choices?.[0]?.message?.reasoning_content || data.choices?.[0]?.message?.reasoning || "";
    const merged = deepThinking && reasoning ? `<think>${reasoning}</think>\n\n${content}` : content;

    return Response.json({ content: merged });
  } catch {
    return Response.json({ error: "服务器处理请求失败" }, { status: 500 });
  }
}
