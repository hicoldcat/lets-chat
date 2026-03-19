"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { GearIcon, LogoIcon, MenuIcon, RefreshIcon } from "@/components/chat/icons";
import { MessageMarkdown } from "@/components/chat/message-markdown";
import { buildUserContent, createConversation, createId, formatFileSize, readAttachment } from "@/lib/chat-helpers";
import { PROVIDERS, getProviderConfig } from "@/lib/providers";
import { AttachmentItem, ChatMessage, ChatSettings, Conversation, STORAGE_KEYS, defaultSettings } from "@/types/chat";

function sanitizeAssistantContent(content: string, allowReasoning: boolean) {
  if (allowReasoning) {
    return content;
  }

  // Remove complete <think>...</think> blocks and hide unfinished think blocks while streaming.
  let sanitized = content
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "");

  // Fallback: strip leading reasoning sections like "Thinking:" / "Reasoning:".
  // We only strip when these prefixes appear at the beginning of the assistant output.
  const leadingReasoningBlock =
    /^\s*(?:(?:\*\*|__)?(?:thinking|reasoning|思考|推理)(?:\*\*|__)?\s*[:：]?\s*[\s\S]*?(?:\n{2,}|$))/i;
  const leadingReasoningHeading =
    /^\s{0,3}(?:#{1,6}\s*)?(?:thinking|reasoning|思考|推理)\s*[:：]?\s*\n[\s\S]*?(?:\n{2,}|$)/i;

  let changed = true;
  while (changed) {
    changed = false;
    const next = sanitized.replace(leadingReasoningBlock, "").replace(leadingReasoningHeading, "");
    if (next !== sanitized) {
      sanitized = next;
      changed = true;
    }
  }

  return sanitized;
}

type ContentSegment = {
  kind: "text" | "think";
  content: string;
};

function isMeaningfulThinkContent(input: string) {
  const text = input.replace(/\s+/g, "").trim();
  if (!text) {
    return false;
  }

  // Only punctuation / symbols -> treat as noise.
  if (/^[\p{P}\p{S}…。，、！？；：（）【】《》“”‘’·~`!@#$%^&*()_+\-=\[\]{}|;:'",.<>/?]+$/u.test(text)) {
    return false;
  }

  // Common ultra-short filler tokens in reasoning streams.
  if (/^(嗯|哦|啊|呃|额|em+|uh+|hmm+|erm+|\.\.\.|…+)$/i.test(text)) {
    return false;
  }

  return true;
}

function splitThinkContent(content: string): ContentSegment[] {
  const lower = content.toLowerCase();
  const segments: ContentSegment[] = [];
  let cursor = 0;

  while (cursor < content.length) {
    const thinkStart = lower.indexOf("<think>", cursor);
    if (thinkStart === -1) {
      const tail = content.slice(cursor);
      if (tail) {
        segments.push({ kind: "text", content: tail });
      }
      break;
    }

    if (thinkStart > cursor) {
      segments.push({ kind: "text", content: content.slice(cursor, thinkStart) });
    }

    const thinkBodyStart = thinkStart + 7;
    const thinkEnd = lower.indexOf("</think>", thinkBodyStart);

    if (thinkEnd === -1) {
      segments.push({ kind: "think", content: content.slice(thinkBodyStart) });
      break;
    }

    segments.push({ kind: "think", content: content.slice(thinkBodyStart, thinkEnd) });
    cursor = thinkEnd + 8;
  }

  return segments.filter((segment) => {
    if (segment.kind === "think") {
      return isMeaningfulThinkContent(segment.content);
    }
    return segment.content.trim().length > 0;
  });
}

export default function Home() {
  const [settings, setSettings] = useState<ChatSettings>(defaultSettings);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState("");
  const [input, setInput] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [modelOptionsByProvider, setModelOptionsByProvider] = useState<Record<string, string[]>>({});
  const [loadingModels, setLoadingModels] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const activeConversation = useMemo(() => {
    return conversations.find((conversation) => conversation.id === activeConversationId);
  }, [conversations, activeConversationId]);

  // Keep model list isolated per provider, and still show current selected model if not in cache.
  const selectableModels = useMemo(() => {
    const modelOptions = modelOptionsByProvider[settings.provider] || [];
    if (!settings.model) {
      return modelOptions;
    }
    if (modelOptions.includes(settings.model)) {
      return modelOptions;
    }
    return [settings.model, ...modelOptions];
  }, [modelOptionsByProvider, settings.model, settings.provider]);

  // Restore persisted settings and conversations on first load.
  useEffect(() => {
    const cachedSettings = localStorage.getItem(STORAGE_KEYS.settings);
    const cachedModelOptions = localStorage.getItem(STORAGE_KEYS.modelOptions);
    const cachedConversations = localStorage.getItem(STORAGE_KEYS.conversations);
    const cachedActiveConversation = localStorage.getItem(STORAGE_KEYS.activeConversation);

    let initialModel = defaultSettings.model;

    if (cachedSettings) {
      try {
        const parsedSettings = { ...defaultSettings, ...JSON.parse(cachedSettings) } as ChatSettings;
        setSettings(parsedSettings);
        initialModel = parsedSettings.model;
      } catch {
        localStorage.removeItem(STORAGE_KEYS.settings);
      }
    }

    if (cachedModelOptions) {
      try {
        const parsed = JSON.parse(cachedModelOptions) as unknown;
        if (Array.isArray(parsed)) {
          // Backward compatibility: old format was string[]
          const cleaned = parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
          setModelOptionsByProvider({ [defaultSettings.provider]: cleaned });
        } else if (parsed && typeof parsed === "object") {
          const cleanedMap: Record<string, string[]> = {};
          Object.entries(parsed).forEach(([provider, models]) => {
            if (Array.isArray(models)) {
              cleanedMap[provider] = models.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
            }
          });
          setModelOptionsByProvider(cleanedMap);
        }
      } catch {
        localStorage.removeItem(STORAGE_KEYS.modelOptions);
      }
    }

    if (cachedConversations) {
      try {
        const parsed = JSON.parse(cachedConversations) as Conversation[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setConversations(parsed);
          const activeId = cachedActiveConversation && parsed.some((item) => item.id === cachedActiveConversation)
            ? cachedActiveConversation
            : parsed[0].id;
          setActiveConversationId(activeId);
          return;
        }
      } catch {
        localStorage.removeItem(STORAGE_KEYS.conversations);
      }
    }

    const firstConversation = createConversation("新会话", initialModel);
    setConversations([firstConversation]);
    setActiveConversationId(firstConversation.id);
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.modelOptions, JSON.stringify(modelOptionsByProvider));
  }, [modelOptionsByProvider]);

  useEffect(() => {
    if (conversations.length > 0) {
      localStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(conversations));
    }
  }, [conversations]);

  useEffect(() => {
    if (activeConversationId) {
      localStorage.setItem(STORAGE_KEYS.activeConversation, activeConversationId);
    }
  }, [activeConversationId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [conversations, activeConversationId]);

  const canSend = useMemo(() => {
    const hasInput = Boolean(input.trim()) || pendingAttachments.length > 0;
    return hasInput && !loading && Boolean(activeConversation);
  }, [input, pendingAttachments.length, loading, activeConversation]);

  const updateConversation = (conversationId: string, updater: (conversation: Conversation) => Conversation) => {
    setConversations((previous) => previous.map((conversation) => (conversation.id === conversationId ? updater(conversation) : conversation)));
  };

  const createNewConversation = () => {
    const conversation = createConversation("新会话", settings.model);
    setConversations((previous) => [conversation, ...previous]);
    setActiveConversationId(conversation.id);
    setError(null);
    setInput("");
    setPendingAttachments([]);
    setMobileDrawerOpen(false);
  };

  const deleteConversation = (conversationId: string) => {
    setConversations((previous) => {
      const next = previous.filter((item) => item.id !== conversationId);
      if (next.length === 0) {
        const fallback = createConversation("新会话", settings.model);
        setActiveConversationId(fallback.id);
        return [fallback];
      }

      if (activeConversationId === conversationId) {
        setActiveConversationId(next[0].id);
      }

      return next;
    });
  };

  const readSelectedFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) {
      return;
    }

    try {
      const parsed = await Promise.all(Array.from(files).map((file) => readAttachment(file)));
      setPendingAttachments((previous) => [...previous, ...parsed]);
      setError(null);
    } catch {
      setError("读取附件失败，请重试");
    } finally {
      event.target.value = "";
    }
  };

  const removeAttachment = (attachmentId: string) => {
    setPendingAttachments((previous) => previous.filter((item) => item.id !== attachmentId));
  };

  const copyMessage = async (messageId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessageId(messageId);
      window.setTimeout(() => {
        setCopiedMessageId((current) => (current === messageId ? null : current));
      }, 1200);
    } catch {
      setError("复制失败，请重试");
    }
  };

  const getEndpoint = () => (settings.mockMode ? "/api/mock-chat" : "/api/chat");

  // Switch provider and preload its default base URL for better out-of-box experience.
  const onProviderChange = (provider: ChatSettings["provider"]) => {
    const providerConfig = getProviderConfig(provider);
    setSettings((previous) => ({
      ...previous,
      provider,
      baseUrl: previous.provider === provider ? previous.baseUrl : providerConfig.baseUrl,
    }));
  };

  const loadModels = async () => {
    if (!settings.baseUrl.trim() || !settings.apiKey.trim()) {
      setTestResult("请先填写 Base URL 和 API Key，再刷新模型列表");
      return;
    }

    setLoadingModels(true);
    setTestResult(null);

    try {
      const response = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: settings.provider, apiKey: settings.apiKey, baseUrl: settings.baseUrl }),
      });

      const result = (await response.json()) as { models?: string[]; error?: string };
      if (!response.ok) {
        throw new Error(result.error || "查询模型失败");
      }

      const models = Array.isArray(result.models) ? result.models : [];
      if (models.length === 0) {
        throw new Error("未查询到可用模型，请检查服务端是否返回 /models");
      }

      setModelOptionsByProvider((previous) => ({
        ...previous,
        [settings.provider]: models,
      }));
      if (!models.includes(settings.model)) {
        setSettings((previous) => ({ ...previous, model: models[0] }));
      }
      setTestResult(`已获取 ${models.length} 个模型`);
    } catch (error) {
      setTestResult(error instanceof Error ? error.message : "刷新模型失败");
    } finally {
      setLoadingModels(false);
    }
  };

  const testConnection = async () => {
    // Test button validates connection by querying model list.
    if (!settings.apiKey.trim() || !settings.baseUrl.trim()) {
      setTestResult("请先在设置中配置 API Key 和 Base URL");
      return;
    }

    setTestingConnection(true);
    setTestResult(null);

    try {
      const response = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: settings.provider,
          apiKey: settings.apiKey,
          baseUrl: settings.baseUrl,
        }),
      });

      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        setTestResult(`连接失败：${result.error || "请求异常"}`);
        return;
      }

      const result = (await response.json()) as { models?: string[] };
      const count = Array.isArray(result.models) ? result.models.length : 0;
      setTestResult(`连接成功：已查询到 ${count} 个模型`);
    } catch {
      setTestResult("连接失败：网络或服务异常");
    } finally {
      setTestingConnection(false);
    }
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSend || !activeConversation) {
      return;
    }

    if (!settings.mockMode && (!settings.apiKey.trim() || !settings.model.trim() || !settings.baseUrl.trim())) {
      setError("请先在设置中配置 API Key、模型和 Base URL");
      return;
    }

    setError(null);

    const conversationId = activeConversation.id;
    const allowReasoning = settings.deepThinking;
    const prompt = input.trim() || "请读取并总结我上传的附件内容";
    const composedContent = buildUserContent(prompt, pendingAttachments);
    const userMessage: ChatMessage = { id: createId(), role: "user", content: composedContent };
    const assistantMessageId = createId();

    const firstUserMessage = activeConversation.messages.find((message) => message.role === "user");
    const nextTitle = !firstUserMessage ? prompt.slice(0, 24) || "新会话" : activeConversation.title;

    const messagesForRequest = [...activeConversation.messages, userMessage];
    const payloadMessages = settings.systemPrompt.trim()
      ? [{ role: "system" as const, content: settings.systemPrompt.trim() }, ...messagesForRequest]
      : messagesForRequest;

    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      title: nextTitle,
      updatedAt: Date.now(),
      messages: [...conversation.messages, userMessage, { id: assistantMessageId, role: "assistant", content: "" }],
    }));

    setInput("");
    setPendingAttachments([]);
    setLoading(true);

    try {
      const response = await fetch(getEndpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: settings.provider,
          apiKey: settings.apiKey,
          model: settings.model,
          baseUrl: settings.baseUrl,
          messages: payloadMessages,
          stream: true,
          deepThinking: settings.deepThinking,
          smartSearch: settings.smartSearch,
        }),
      });

      if (!response.ok) {
        let message = "请求失败，请检查配置后重试";
        try {
          const result = (await response.json()) as { error?: string };
          if (typeof result.error === "string") {
            message = result.error;
          }
        } catch {
          message = "请求失败，请检查配置后重试";
        }
        throw new Error(message);
      }

      if (!response.body) {
        throw new Error("模型未返回流式内容");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulatedRaw = "";
      const isEventStream = response.headers.get("content-type")?.includes("text/event-stream");
      let pendingEventText = "";
      let eventDataLines: string[] = [];

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }

        const chunkText = decoder.decode(value, { stream: true });

        if (isEventStream) {
          pendingEventText += chunkText;
          const lines = pendingEventText.split("\n");
          pendingEventText = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;

            // Empty line means one SSE event is complete.
            if (line === "") {
              const eventData = eventDataLines.join("\n");
              eventDataLines = [];

              if (!eventData || eventData === "[DONE]") {
                continue;
              }

              accumulatedRaw += eventData;
              continue;
            }

            if (!line.startsWith("data:")) {
              continue;
            }

            // Per SSE spec, remove one leading space after "data:" if present.
            const data = line.startsWith("data: ") ? line.slice(6) : line.slice(5);
            eventDataLines.push(data);
          }
        } else {
          accumulatedRaw += chunkText;
        }

        const rendered = sanitizeAssistantContent(accumulatedRaw, allowReasoning);

        updateConversation(conversationId, (conversation) => ({
          ...conversation,
          updatedAt: Date.now(),
          messages: conversation.messages.map((message) =>
            message.id === assistantMessageId ? { ...message, content: rendered } : message,
          ),
        }));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "请求失败";
      setError(message);
      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        updatedAt: Date.now(),
        messages: conversation.messages.map((item) =>
          item.id === assistantMessageId ? { ...item, content: `请求失败：${message}` } : item,
        ),
      }));
    } finally {
      setLoading(false);
    }
  };

  const mockMode = settings.mockMode;

  return (
    <div className="relative h-dvh overflow-hidden p-3 sm:p-5">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_4%_8%,rgba(245,158,11,.24),transparent_32%),radial-gradient(circle_at_92%_10%,rgba(59,130,246,.28),transparent_35%),radial-gradient(circle_at_55%_98%,rgba(236,72,153,.24),transparent_38%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(rgba(15,23,42,.35)_0.4px,transparent_0.4px)] [background-size:5px_5px]" />

      <div className="relative mx-auto flex h-full w-full max-w-7xl overflow-hidden rounded-[28px] border-2 border-slate-900/60 bg-[#fffdf7]/80 shadow-[8px_8px_0_0_rgba(15,23,42,.85)] backdrop-blur-xl">
        <aside className="hidden h-full w-[320px] flex-col border-r-2 border-slate-900/55 bg-[#fff9eb]/85 p-4 lg:flex">
          <div className="rounded-2xl border-2 border-slate-900 bg-gradient-to-br from-[#a7f3d0] via-[#bfdbfe] to-[#c4b5fd] p-4 text-slate-900 shadow-[4px_4px_0_0_rgba(15,23,42,.85)]">
            <div className="flex items-center gap-3">
              <LogoIcon />
              <div>
                <h1 className="text-lg font-black tracking-wide">Let&apos;s Chat</h1>
                <p className="text-xs text-slate-700">AI chat, streaming, markdown</p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={createNewConversation}
            className="mt-3 w-full rounded-xl border-2 border-slate-900/70 bg-gradient-to-r from-[#fbcfe8] via-[#ddd6fe] to-[#bfdbfe] px-4 py-2 text-sm font-bold text-slate-800 shadow-[3px_3px_0_0_rgba(15,23,42,.35)] transition hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none"
          >
            + 新建会话
          </button>

          <div className="mt-3 flex-1 overflow-hidden rounded-2xl border-2 border-slate-900 bg-white p-2 shadow-[3px_3px_0_0_rgba(15,23,42,.45)]">
            <p className="px-2 pb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Conversations</p>
            <div className="thin-scrollbar h-full max-h-[62vh] space-y-2 overflow-y-auto pr-1">
              {conversations.map((conversation) => {
                const active = conversation.id === activeConversationId;
                return (
                  <div key={conversation.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveConversationId(conversation.id)}
                      className={`flex-1 truncate rounded-xl border px-3 py-2 text-left text-sm font-medium transition ${
                        active
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {conversation.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteConversation(conversation.id)}
                      className="rounded-lg px-2 py-2 text-xs text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100"
                      aria-label="Delete conversation"
                      title="删除会话"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5">
                        <path d="M3 6h18" />
                        <path d="M8 6V4h8v2" />
                        <path d="M6 6l1 14h10l1-14" />
                        <path d="M10 10v6M14 10v6" />
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="mt-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-900 bg-white text-slate-700 shadow-[2px_2px_0_0_rgba(15,23,42,.45)] transition hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none"
            aria-label="Open settings"
          >
            <GearIcon />
          </button>
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-white/70">
          <div className="flex items-center justify-between border-b-2 border-slate-900/45 bg-white/80 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border-2 border-slate-900 bg-white text-slate-700 shadow-[2px_2px_0_0_rgba(15,23,42,.45)] lg:hidden"
                aria-label="Open conversations"
              >
                <MenuIcon />
              </button>

              <p className="max-w-[52vw] truncate text-sm font-black text-slate-900 lg:max-w-none lg:text-base">{activeConversation?.title || "新会话"}</p>
            </div>

            <div className="flex items-center gap-2">
              {mockMode ? (
                <span className="rounded-full border border-[#f59e0b] bg-[#fef3c7] px-3 py-1 text-xs font-bold text-[#92400e]">Mock Mode</span>
              ) : null}
              <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{settings.model || "No model"}</span>
            </div>
          </div>

          <div ref={scrollRef} className="thin-scrollbar flex-1 min-w-0 space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
            {(() => {
              const streamingMessageId = loading
                ? activeConversation?.messages[activeConversation.messages.length - 1]?.id
                : null;

              return activeConversation?.messages.map((message) => {
                const fromUser = message.role === "user";
                const isAnimating = Boolean(streamingMessageId && message.id === streamingMessageId);
                return (
                  <div key={message.id} className={`flex ${fromUser ? "justify-end" : "justify-start"}`}>
                    <div className={`flex max-w-[86%] flex-col sm:max-w-[72%] ${fromUser ? "items-end" : "items-start"}`}>
                      <div
                        className={`w-full overflow-hidden rounded-2xl border-2 px-4 py-3 text-sm leading-7 shadow-[3px_3px_0_0_rgba(15,23,42,.28)] ${isAnimating ? "streaming-pulse" : ""} ${
                          fromUser
                            ? "border-slate-900 bg-gradient-to-br from-[#4f46e5] via-[#0ea5e9] to-[#14b8a6] text-white"
                            : "border-slate-200 bg-white text-slate-800"
                        }`}
                      >
                        {(() => {
                          const renderedContent = message.content || (loading ? "正在生成..." : "");
                          const segments = splitThinkContent(renderedContent);

                          if (segments.length === 0) {
                            return <MessageMarkdown content={renderedContent} isAnimating={isAnimating} />;
                          }

                          return segments.map((segment, index) => {
                            if (segment.kind === "think") {
                              return (
                                <details key={`${message.id}-think-${index}`} open className="think-block mb-2 last:mb-0">
                                  <summary>思考过程</summary>
                                  <div className="mt-2">
                                    <MessageMarkdown content={segment.content} isAnimating={isAnimating} />
                                  </div>
                                </details>
                              );
                            }

                            return <MessageMarkdown key={`${message.id}-text-${index}`} content={segment.content} isAnimating={isAnimating} />;
                          });
                        })()}
                      </div>
                      <button
                        type="button"
                        onClick={() => copyMessage(message.id, message.content || "")}
                        className="mt-1 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                        aria-label="Copy message"
                        title={copiedMessageId === message.id ? "已复制" : "复制消息"}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5">
                          <rect x="9" y="9" width="11" height="11" rx="2" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              });
            })()}
          </div>

          <div className="border-t-2 border-slate-900/45 bg-white/90 p-4">
            {error ? <p className="mb-2 text-sm text-rose-600">{error}</p> : null}

            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSettings((previous) => ({ ...previous, deepThinking: !previous.deepThinking }))}
                className={`rounded-full border-2 px-3 py-1.5 text-xs font-bold transition ${
                  settings.deepThinking
                    ? "border-[#2563eb] bg-[#dbeafe] text-[#1d4ed8]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                深度思考
              </button>
              <button
                type="button"
                onClick={() => setSettings((previous) => ({ ...previous, smartSearch: !previous.smartSearch }))}
                className={`rounded-full border-2 px-3 py-1.5 text-xs font-bold transition ${
                  settings.smartSearch
                    ? "border-[#059669] bg-[#d1fae5] text-[#047857]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                智能搜索
              </button>
              <input ref={fileInputRef} type="file" multiple className="hidden" onChange={readSelectedFiles} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-full border-2 border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                上传附件
              </button>
              <button
                type="button"
                onClick={() => setSettings((previous) => ({ ...previous, mockMode: !previous.mockMode }))}
                className={`rounded-full border-2 px-3 py-1.5 text-xs font-bold transition ${
                  settings.mockMode
                    ? "border-[#f59e0b] bg-[#fef3c7] text-[#92400e]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Mock Mode
              </button>
            </div>

            {pendingAttachments.length > 0 ? (
              <div className="mb-3 flex flex-wrap gap-2">
                {pendingAttachments.map((file) => (
                  <div key={file.id} className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs text-slate-700">
                    <span className="max-w-40 truncate">{file.name}</span>
                    <span className="text-slate-400">{formatFileSize(file.size)}</span>
                    <button
                      type="button"
                      onClick={() => removeAttachment(file.id)}
                      className="text-slate-500 transition hover:text-rose-600"
                    >
                      x
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <form onSubmit={sendMessage} className="flex items-end gap-3">
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="输入你的问题，按 Enter 发送（Shift + Enter 换行）"
                rows={2}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    if (canSend) {
                      event.currentTarget.form?.requestSubmit();
                    }
                  }
                }}
                className="min-h-12 flex-1 resize-y rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
              />
              <button
                type="submit"
                disabled={!canSend}
                className="h-12 rounded-2xl border-2 border-slate-900 bg-gradient-to-r from-[#7c3aed] via-[#2563eb] to-[#06b6d4] px-5 text-sm font-bold text-white shadow-[3px_3px_0_0_rgba(15,23,42,.45)] transition hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-300 disabled:shadow-none disabled:opacity-80"
              >
                {loading ? (
                  <span className="inline-flex items-center gap-2">
                    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
                      <path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                    </svg>
                    发送中
                  </span>
                ) : (
                  "发送"
                )}
              </button>
            </form>
          </div>
        </main>
      </div>

      <div
        className={`fixed inset-0 z-30 bg-slate-950/45 transition-opacity duration-200 lg:hidden ${mobileDrawerOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={() => setMobileDrawerOpen(false)}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[300px] bg-[#fff9eb] p-4 shadow-2xl transition-transform duration-300 lg:hidden ${
          mobileDrawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
          <div className="rounded-2xl border-2 border-slate-900 bg-gradient-to-br from-[#a7f3d0] via-[#bfdbfe] to-[#c4b5fd] p-4 text-slate-900">
            <div className="flex items-center gap-3">
              <LogoIcon />
              <div>
                <h2 className="text-lg font-black">Let&apos;s Chat</h2>
              <p className="text-xs text-slate-700">AI chat, streaming, markdown</p>
              </div>
            </div>
          </div>

        <button
          type="button"
          onClick={createNewConversation}
          className="mt-3 w-full rounded-xl border-2 border-slate-900/70 bg-gradient-to-r from-[#fbcfe8] via-[#ddd6fe] to-[#bfdbfe] px-4 py-2 text-sm font-bold text-slate-800"
        >
          + 新建会话
        </button>

        <div className="thin-scrollbar mt-3 max-h-[65vh] space-y-2 overflow-y-auto rounded-xl border-2 border-slate-900/55 bg-white p-2">
          {conversations.map((conversation) => {
            const active = conversation.id === activeConversationId;
            return (
              <button
                key={conversation.id}
                type="button"
                onClick={() => {
                  setActiveConversationId(conversation.id);
                  setMobileDrawerOpen(false);
                }}
                className={`w-full truncate rounded-xl border px-3 py-2 text-left text-sm ${
                  active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-slate-100 text-slate-700"
                }`}
              >
                {conversation.title}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setSettingsModalOpen(true);
            setMobileDrawerOpen(false);
          }}
          className="mt-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-900 bg-white text-slate-700"
          aria-label="Open settings"
        >
          <GearIcon />
        </button>
      </aside>

      {settingsModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onClick={() => setSettingsModalOpen(false)}>
          <div
            className="w-full max-w-xl rounded-2xl border-2 border-slate-900 bg-[#fffdf7] p-5 shadow-[8px_8px_0_0_rgba(15,23,42,.7)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-500">模型配置</p>
                <h2 className="text-lg font-black text-slate-900">Let&apos;s Chat Settings</h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-sm text-slate-500 transition hover:bg-slate-50"
              >
                关闭
              </button>
            </div>

            <div className="space-y-4">
              <label className="block text-sm text-slate-700">
                模型供应商
                <select
                  value={settings.provider}
                  onChange={(event) => onProviderChange(event.target.value as ChatSettings["provider"])}
                  className="mt-1 w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                >
                  {PROVIDERS.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm text-slate-700">
                API Key
                <div className="mt-1 flex items-center rounded-xl border-2 border-slate-200 bg-white pr-1 focus-within:border-sky-300 focus-within:ring-2 focus-within:ring-sky-100">
                  <input
                    type={showApiKey ? "text" : "password"}
                    value={settings.apiKey}
                    onChange={(event) => setSettings((previous) => ({ ...previous, apiKey: event.target.value }))}
                    placeholder="sk-..."
                    className="w-full rounded-xl bg-transparent px-3 py-2 text-sm text-slate-900 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((previous) => !previous)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                    aria-label={showApiKey ? "隐藏 API Key" : "显示 API Key"}
                    title={showApiKey ? "隐藏" : "显示"}
                  >
                    {showApiKey ? (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                        <path d="M3 3 21 21" />
                        <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                        <path d="M9.9 4.2A10.6 10.6 0 0 1 12 4c5.5 0 9.5 4 10.8 8-0.6 1.9-1.8 3.6-3.3 5" />
                        <path d="M6.2 6.2C4.2 7.6 2.7 9.6 1.2 12c2 4 6 8 10.8 8a10.4 10.4 0 0 0 4.1-.8" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                        <path d="M1.2 12C2.5 8 6.5 4 12 4s9.5 4 10.8 8c-1.3 4-5.3 8-10.8 8S2.5 16 1.2 12Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-sm text-slate-700">
                  <span className="flex h-7 items-center justify-between">
                    <span>模型</span>
                    <button
                      type="button"
                      onClick={loadModels}
                      disabled={loadingModels}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                      title={loadingModels ? "刷新中..." : "刷新模型列表"}
                    >
                      <RefreshIcon />
                    </button>
                  </span>
                  <select
                    value={settings.model}
                    onChange={(event) => setSettings((previous) => ({ ...previous, model: event.target.value }))}
                    className="mt-1 w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                  >
                    <option value="">请选择模型（或点击刷新）</option>
                    {selectableModels.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm text-slate-700">
                  <span className="flex h-7 items-center justify-between">
                    <span>Base URL</span>
                    <span className="inline-flex h-7 w-7" aria-hidden="true" />
                  </span>
                  <input
                    type="text"
                    value={settings.baseUrl}
                    onChange={(event) => setSettings((previous) => ({ ...previous, baseUrl: event.target.value }))}
                    placeholder={getProviderConfig(settings.provider).baseUrl || "https://api.openai.com/v1"}
                    className="mt-1 w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                  />
                </label>
              </div>

              <label className="block text-sm text-slate-700">
                System Prompt
                <textarea
                  value={settings.systemPrompt}
                  onChange={(event) => setSettings((previous) => ({ ...previous, systemPrompt: event.target.value }))}
                  rows={4}
                  className="mt-1 w-full resize-y rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={testConnection}
                  disabled={testingConnection}
                  className="rounded-xl border-2 border-slate-900 bg-gradient-to-r from-[#f59e0b] to-[#fb7185] px-3 py-2 text-sm font-bold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {testingConnection ? "测试中..." : "测试连接"}
                </button>
                {testResult ? <p className="text-sm text-slate-600">{testResult}</p> : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
