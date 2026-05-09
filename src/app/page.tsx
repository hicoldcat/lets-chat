"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { GearIcon, LogoIcon, MenuIcon, RefreshIcon } from "@/components/chat/icons";
import { MessageMarkdown } from "@/components/chat/message-markdown";
import { createConversation, createId } from "@/lib/chat-helpers";
import type { ProviderConfig } from "@/lib/providers";
import { isCustomProviderId } from "@/lib/providers";
import { ChatMessage, ChatSettings, Conversation, ModelConfiguration, STORAGE_KEYS, defaultSettings } from "@/types/chat";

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

function createModelConfiguration(name: string, settings: ChatSettings): ModelConfiguration {
  const now = Date.now();
  return {
    id: createId(),
    name,
    settings,
    createdAt: now,
    updatedAt: now,
  };
}

function sanitizeModelConfigurations(input: unknown) {
  if (!Array.isArray(input)) {
    return [];
  }

  return input
    .filter((item): item is Partial<ModelConfiguration> & { settings: Partial<ChatSettings> } => {
      return Boolean(item && typeof item === "object" && "settings" in item && item.settings && typeof item.settings === "object");
    })
    .map((item, index) => ({
      id: typeof item.id === "string" && item.id.trim() ? item.id : createId(),
      name: typeof item.name === "string" && item.name.trim() ? item.name : `模型配置 ${index + 1}`,
      settings: { ...defaultSettings, ...item.settings },
      createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
      updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : Date.now(),
    }));
}

function isSettingsComplete(settings: ChatSettings) {
  return Boolean(
    settings.provider.trim() &&
      settings.apiKey.trim() &&
      settings.model.trim() &&
      settings.baseUrl.trim(),
  );
}

export default function Home() {
  const [settings, setSettings] = useState<ChatSettings>(defaultSettings);
  const [draftSettings, setDraftSettings] = useState<ChatSettings>(defaultSettings);
  const [draftConfigurationName, setDraftConfigurationName] = useState("默认配置");
  const [modelConfigurations, setModelConfigurations] = useState<ModelConfiguration[]>([]);
  const [activeModelConfigurationId, setActiveModelConfigurationId] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState("");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [settingsPageOpen, setSettingsPageOpen] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [providerOptions, setProviderOptions] = useState<ProviderConfig[]>([]);
  const [modelOptionsByProvider, setModelOptionsByProvider] = useState<Record<string, { id: string; reasoning: boolean }[]>>({});
  const [loadingModels, setLoadingModels] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  const activeConversation = useMemo(() => {
    return conversations.find((conversation) => conversation.id === activeConversationId);
  }, [conversations, activeConversationId]);

  // Keep model list isolated per provider, and still show current selected model if not in cache.
  const draftSelectableModels = useMemo(() => {
    const modelOptions = modelOptionsByProvider[draftSettings.provider] || [];
    const modelIds = modelOptions.map((m) => m.id);
    if (!draftSettings.model) {
      return modelIds;
    }
    if (modelIds.includes(draftSettings.model)) {
      return modelIds;
    }
    return [draftSettings.model, ...modelIds];
  }, [draftSettings.model, draftSettings.provider, modelOptionsByProvider]);

  const currentModelSupportsReasoning = useMemo(() => {
    if (isCustomProviderId(settings.provider)) {
      return true;
    }
    const modelOptions = modelOptionsByProvider[settings.provider] || [];
    const match = modelOptions.find((m) => m.id === settings.model);
    return match?.reasoning ?? false;
  }, [settings.provider, settings.model, modelOptionsByProvider]);

  // Restore persisted settings and conversations on first load.
  useEffect(() => {
    const cachedSettings = localStorage.getItem(STORAGE_KEYS.settings);
    const cachedModelConfigurations = localStorage.getItem(STORAGE_KEYS.modelConfigurations);
    const cachedActiveModelConfiguration = localStorage.getItem(STORAGE_KEYS.activeModelConfiguration);
    const cachedModelOptions = localStorage.getItem(STORAGE_KEYS.modelOptions);
    const cachedConversations = localStorage.getItem(STORAGE_KEYS.conversations);
    const cachedActiveConversation = localStorage.getItem(STORAGE_KEYS.activeConversation);

    let initialSettings = defaultSettings;

    if (cachedModelConfigurations) {
      try {
        const parsedConfigurations = sanitizeModelConfigurations(JSON.parse(cachedModelConfigurations));
        if (parsedConfigurations.length > 0) {
          const activeConfiguration =
            parsedConfigurations.find((configuration) => configuration.id === cachedActiveModelConfiguration) || parsedConfigurations[0];
          setModelConfigurations(parsedConfigurations);
          setActiveModelConfigurationId(activeConfiguration.id);
          setSettings(activeConfiguration.settings);
          setDraftSettings(activeConfiguration.settings);
          setDraftConfigurationName(activeConfiguration.name);
          initialSettings = activeConfiguration.settings;
        }
      } catch {
        localStorage.removeItem(STORAGE_KEYS.modelConfigurations);
        localStorage.removeItem(STORAGE_KEYS.activeModelConfiguration);
      }
    }

    if (!cachedModelConfigurations) {
      try {
        const parsedSettings = cachedSettings ? ({ ...defaultSettings, ...JSON.parse(cachedSettings) } as ChatSettings) : defaultSettings;
        const migratedConfiguration = createModelConfiguration("默认配置", parsedSettings);
        setModelConfigurations([migratedConfiguration]);
        setActiveModelConfigurationId(migratedConfiguration.id);
        setSettings(parsedSettings);
        setDraftSettings(parsedSettings);
        setDraftConfigurationName(migratedConfiguration.name);
        initialSettings = parsedSettings;
      } catch {
        const fallbackConfiguration = createModelConfiguration("默认配置", defaultSettings);
        localStorage.removeItem(STORAGE_KEYS.settings);
        setModelConfigurations([fallbackConfiguration]);
        setActiveModelConfigurationId(fallbackConfiguration.id);
        setDraftSettings(fallbackConfiguration.settings);
        setDraftConfigurationName(fallbackConfiguration.name);
      }
    }

    if (cachedModelOptions) {
      try {
        const parsed = JSON.parse(cachedModelOptions) as unknown;
        if (Array.isArray(parsed)) {
          // Backward compatibility: old format was string[]
          const cleaned = parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
          setModelOptionsByProvider({ [defaultSettings.provider]: cleaned.map((id) => ({ id, reasoning: false })) });
        } else if (parsed && typeof parsed === "object") {
          const cleanedMap: Record<string, { id: string; reasoning: boolean }[]> = {};
          Object.entries(parsed).forEach(([provider, models]) => {
            if (Array.isArray(models)) {
              cleanedMap[provider] = models
                .filter((item): item is string | { id: string; reasoning: boolean } => {
                  if (typeof item === "string" && item.trim().length > 0) return true;
                  if (item && typeof item === "object" && "id" in item && typeof (item as { id: string }).id === "string") return true;
                  return false;
                })
                .map((item) =>
                  typeof item === "string"
                    ? { id: item, reasoning: false }
                    : { id: item.id, reasoning: (item as { reasoning?: boolean }).reasoning ?? false },
                );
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

    const firstConversation = createConversation("新会话", initialSettings.model);
    setConversations([firstConversation]);
    setActiveConversationId(firstConversation.id);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadProviders() {
      try {
        const response = await fetch("/api/providers");
        const result = (await response.json()) as { providers?: ProviderConfig[]; error?: string };
        if (!response.ok || !Array.isArray(result.providers) || result.providers.length === 0) {
          throw new Error(result.error || "查询供应商失败");
        }

        const providers = result.providers;

        if (cancelled) {
          return;
        }

        setProviderOptions(providers);
        setSettings((previous) => {
          const currentProvider = providers.find((provider) => provider.id === previous.provider);
          if (currentProvider) {
            return previous;
          }

          const fallback = providers[0];
          const nextSettings = {
            ...previous,
            provider: fallback?.id || defaultSettings.provider,
            baseUrl: fallback?.baseUrl || defaultSettings.baseUrl,
            model: defaultSettings.model,
          };
          setDraftSettings(nextSettings);
          return nextSettings;
        });
      } catch (error) {
        if (!cancelled) {
          setError(error instanceof Error ? error.message : "查询供应商失败");
        }
      }
    }

    loadProviders();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (modelConfigurations.length > 0) {
      localStorage.setItem(STORAGE_KEYS.modelConfigurations, JSON.stringify(modelConfigurations));
    }
  }, [modelConfigurations]);

  useEffect(() => {
    if (activeModelConfigurationId) {
      localStorage.setItem(STORAGE_KEYS.activeModelConfiguration, activeModelConfigurationId);
    }
  }, [activeModelConfigurationId]);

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
    const hasInput = Boolean(input.trim());
    return hasInput && !loading && Boolean(activeConversation) && isSettingsComplete(settings);
  }, [input, loading, activeConversation, settings]);

  const canSendMock = useMemo(() => {
    const hasInput = Boolean(input.trim());
    return hasInput && !loading && Boolean(activeConversation);
  }, [activeConversation, input, loading]);

  const activeSettingsIncomplete = !isSettingsComplete(settings);

  const updateSettings = (updater: (previous: ChatSettings) => ChatSettings) => {
    setSettings((previous) => {
      const next = updater(previous);
      setModelConfigurations((configurations) =>
        configurations.map((configuration) =>
          configuration.id === activeModelConfigurationId
            ? { ...configuration, settings: next, updatedAt: Date.now() }
            : configuration,
        ),
      );
      return next;
    });
  };

  const switchModelConfiguration = (configurationId: string) => {
    const configuration = modelConfigurations.find((item) => item.id === configurationId);
    if (!configuration) {
      return;
    }

    setActiveModelConfigurationId(configuration.id);
    setSettings(configuration.settings);
    setDraftSettings(configuration.settings);
    setDraftConfigurationName(configuration.name);
    setTestResult(null);
  };

  const addModelConfiguration = () => {
    const nextIndex = modelConfigurations.length + 1;
    const configuration = createModelConfiguration(`模型配置 ${nextIndex}`, {
      ...defaultSettings,
      provider: providerOptions[0]?.id || defaultSettings.provider,
      baseUrl: providerOptions[0]?.baseUrl || defaultSettings.baseUrl,
    });

    setModelConfigurations((previous) => [...previous, configuration]);
    setActiveModelConfigurationId(configuration.id);
    setSettings(configuration.settings);
    setDraftSettings(configuration.settings);
    setDraftConfigurationName(configuration.name);
    setTestResult(null);
  };

  const deleteModelConfiguration = (configurationId: string) => {
    if (modelConfigurations.length <= 1) {
      setTestResult("至少保留一个模型配置");
      return;
    }

    setModelConfigurations((previous) => {
      const next = previous.filter((configuration) => configuration.id !== configurationId);
      if (configurationId === activeModelConfigurationId) {
        const fallback = next[0];
        setActiveModelConfigurationId(fallback.id);
        setSettings(fallback.settings);
        setDraftSettings(fallback.settings);
        setDraftConfigurationName(fallback.name);
      }
      return next;
    });
    setTestResult(null);
  };

  const saveModelConfiguration = () => {
    if (!draftConfigurationName.trim()) {
      setTestResult("请填写配置名称");
      return;
    }

    if (!isSettingsComplete(draftSettings)) {
      setTestResult("请填写完整的模型供应商、API Key、模型和 Base URL");
      return;
    }

    const trimmedName = draftConfigurationName.trim();
    setModelConfigurations((previous) =>
      previous.map((configuration) =>
        configuration.id === activeModelConfigurationId
          ? { ...configuration, name: trimmedName, settings: draftSettings, updatedAt: Date.now() }
          : configuration,
      ),
    );
    setSettings(draftSettings);
    setDraftConfigurationName(trimmedName);
    setTestResult("配置已保存");
  };

  const updateDraftProvider = (provider: ChatSettings["provider"]) => {
    const providerConfig = providerOptions.find((item) => item.id === provider);
    setDraftSettings((previous) => ({
      ...previous,
      provider,
      baseUrl: previous.provider === provider ? previous.baseUrl : providerConfig?.baseUrl || "",
      model: previous.provider === provider ? previous.model : "",
    }));
  };

  const renameModelConfiguration = (name: string) => {
    setDraftConfigurationName(name);
  };

  const updateConversation = (conversationId: string, updater: (conversation: Conversation) => Conversation) => {
    setConversations((previous) => previous.map((conversation) => (conversation.id === conversationId ? updater(conversation) : conversation)));
  };

  const createNewConversation = () => {
    const conversation = createConversation("新会话", settings.model);
    setConversations((previous) => [conversation, ...previous]);
    setActiveConversationId(conversation.id);
    setError(null);
    setInput("");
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

  const loadModels = async () => {
    const targetSettings = settingsPageOpen ? draftSettings : settings;
    setLoadingModels(true);
    setTestResult(null);

    try {
      const response = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: targetSettings.provider }),
      });

      const result = (await response.json()) as { models?: { id: string; reasoning: boolean }[]; manualModel?: boolean; error?: string };
      if (!response.ok) {
        throw new Error(result.error || "查询模型失败");
      }

      if (result.manualModel) {
        setModelOptionsByProvider((previous) => ({
          ...previous,
          [targetSettings.provider]: [],
        }));
        setTestResult("该供应商需要手动填写模型名称");
        return;
      }

      const models = Array.isArray(result.models) ? result.models : [];
      if (models.length === 0) {
        throw new Error("未查询到可用模型");
      }

      setModelOptionsByProvider((previous) => ({
        ...previous,
        [targetSettings.provider]: models,
      }));
      const modelIds = models.map((m) => m.id);
      if (!modelIds.includes(targetSettings.model)) {
        if (settingsPageOpen) {
          setDraftSettings((previous) => ({ ...previous, model: modelIds[0] }));
        } else {
          updateSettings((previous) => ({ ...previous, model: modelIds[0] }));
        }
      }
      setTestResult(`已获取 ${models.length} 个模型`);
    } catch (error) {
      setTestResult(error instanceof Error ? error.message : "刷新模型失败");
    } finally {
      setLoadingModels(false);
    }
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement> | null, endpoint = "/api/chat") => {
    event?.preventDefault();
    const usingMock = endpoint === "/api/mock-chat";
    if (!(usingMock ? canSendMock : canSend) || !activeConversation) {
      return;
    }

    if (!usingMock && activeSettingsIncomplete) {
      setError("当前模型配置不完整，请先在模型配置页面补全并保存");
      return;
    }

    setError(null);

    const conversationId = activeConversation.id;
    const allowReasoning = !usingMock && settings.deepThinking;
    const prompt = input.trim();
    const userMessage: ChatMessage = { id: createId(), role: "user", content: prompt };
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
    setLoading(true);

    try {
      const response = await fetch(endpoint, {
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

  const draftProviderConfig = providerOptions.find((provider) => provider.id === draftSettings.provider) || providerOptions[0];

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
                <p className="text-xs text-slate-700">One prompt, infinite possibilities.</p>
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
            onClick={() => setSettingsPageOpen(true)}
            className="mt-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-900 bg-white text-slate-700 shadow-[2px_2px_0_0_rgba(15,23,42,.45)] transition hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none"
            aria-label="Open settings"
          >
            <GearIcon />
          </button>
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-white/70">
          {settingsPageOpen ? (
            <div className="thin-scrollbar flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.24em] text-slate-500">Model Profiles</p>
                  <h2 className="mt-1 text-2xl font-black text-slate-900">模型配置</h2>
                  <p className="mt-1 text-sm text-slate-500">点击左侧配置项即可切换当前使用的模型配置。</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsPageOpen(false)}
                  className="rounded-xl border-2 border-slate-900 bg-white px-4 py-2 text-sm font-bold text-slate-700 shadow-[2px_2px_0_0_rgba(15,23,42,.45)] transition hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none"
                >
                  返回聊天
                </button>
              </div>

              <div className="grid gap-4 xl:grid-cols-[280px_1fr]">
                <section className="rounded-2xl border-2 border-slate-900 bg-[#fff9eb] p-3 shadow-[4px_4px_0_0_rgba(15,23,42,.35)]">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-slate-900">配置列表</h3>
                    <button
                      type="button"
                      onClick={addModelConfiguration}
                      className="rounded-lg border-2 border-slate-900 bg-[#d1fae5] px-3 py-1.5 text-xs font-black text-slate-800 transition hover:bg-[#a7f3d0]"
                    >
                      新增
                    </button>
                  </div>

                  <div className="space-y-2">
                    {modelConfigurations.map((configuration) => {
                      const active = configuration.id === activeModelConfigurationId;
                      return (
                        <button
                          key={configuration.id}
                          type="button"
                          onClick={() => switchModelConfiguration(configuration.id)}
                          className={`w-full rounded-xl border-2 px-3 py-2 text-left transition ${
                            active
                              ? "border-slate-900 bg-slate-900 text-white shadow-[2px_2px_0_0_rgba(15,23,42,.25)]"
                              : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                          }`}
                        >
                          <span className="block truncate text-sm font-black">{configuration.name}</span>
                          <span className={`block truncate text-xs ${active ? "text-slate-300" : "text-slate-500"}`}>
                            {configuration.settings.model || "未选择模型"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-2xl border-2 border-slate-900 bg-[#fffdf7] p-4 shadow-[4px_4px_0_0_rgba(15,23,42,.35)] sm:p-5">
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <label className="block min-w-0 flex-1 text-sm font-bold text-slate-700">
                      配置名称
                      <input
                        type="text"
                        value={draftConfigurationName}
                        onChange={(event) => renameModelConfiguration(event.target.value)}
                        className="mt-1 w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => deleteModelConfiguration(activeModelConfigurationId)}
                      disabled={modelConfigurations.length <= 1}
                      className="mt-6 rounded-xl border-2 border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-600 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      删除配置
                    </button>
                  </div>

                  <div className="space-y-4">
                    <label className="block text-sm text-slate-700">
                      模型供应商
                      <select
                        value={draftSettings.provider}
                        onChange={(event) => updateDraftProvider(event.target.value as ChatSettings["provider"])}
                        className="mt-1 w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                      >
                        {providerOptions.map((provider) => (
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
                          value={draftSettings.apiKey}
                          onChange={(event) => setDraftSettings((previous) => ({ ...previous, apiKey: event.target.value }))}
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

                    <div className="space-y-3">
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
                        {draftProviderConfig?.customModel ? (
                          <input
                            type="text"
                            value={draftSettings.model}
                            onChange={(event) => setDraftSettings((previous) => ({ ...previous, model: event.target.value }))}
                            placeholder="请输入模型名称"
                            className="mt-1 w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                          />
                        ) : (
                          <select
                            value={draftSettings.model}
                            onChange={(event) => setDraftSettings((previous) => ({ ...previous, model: event.target.value }))}
                            className="mt-1 w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                          >
                            <option value="">请选择模型（或点击刷新）</option>
                            {draftSelectableModels.map((model) => (
                              <option key={model} value={model}>
                                {model}
                              </option>
                            ))}
                          </select>
                        )}
                      </label>
                      <label className="block text-sm text-slate-700">
                        <span className="flex h-7 items-center justify-between">
                          <span>Base URL</span>
                          <span className="inline-flex h-7 w-7" aria-hidden="true" />
                        </span>
                        <input
                          type="text"
                          value={draftSettings.baseUrl}
                          onChange={(event) => setDraftSettings((previous) => ({ ...previous, baseUrl: event.target.value }))}
                          placeholder={draftProviderConfig?.baseUrl || "https://api.openai.com/v1"}
                          className="mt-1 w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                        />
                      </label>
                    </div>

                    <label className="block text-sm text-slate-700">
                      System Prompt
                      <textarea
                        value={draftSettings.systemPrompt}
                        onChange={(event) => setDraftSettings((previous) => ({ ...previous, systemPrompt: event.target.value }))}
                        rows={4}
                        className="mt-1 w-full resize-y rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                      />
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={saveModelConfiguration}
                        className="rounded-xl border-2 border-slate-900 bg-gradient-to-r from-[#7c3aed] to-[#2563eb] px-3 py-2 text-sm font-bold text-white transition hover:brightness-105"
                      >
                        保存配置
                      </button>
                      {testResult ? <p className="text-sm text-slate-600">{testResult}</p> : null}
                    </div>
                  </div>
                </section>
              </div>
            </div>
          ) : (
            <>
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
            {activeSettingsIncomplete ? <p className="mb-2 text-sm text-amber-700">当前模型配置不完整，保存完整配置后才能发送消息。</p> : null}

            <div className="mb-3 flex flex-wrap items-center gap-2">
              {currentModelSupportsReasoning ? (
                <button
                  type="button"
                  onClick={() => updateSettings((previous) => ({ ...previous, deepThinking: !previous.deepThinking }))}
                  className={`rounded-full border-2 px-3 py-1.5 text-xs font-bold transition ${
                    settings.deepThinking
                      ? "border-[#2563eb] bg-[#dbeafe] text-[#1d4ed8]"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  深度思考
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => sendMessage(null, "/api/mock-chat")}
                disabled={!canSendMock}
                className="rounded-full border-2 border-[#f59e0b] bg-[#fef3c7] px-3 py-1.5 text-xs font-bold text-[#92400e] transition hover:bg-[#fde68a] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Mock Chat
              </button>
            </div>

            <form onSubmit={(event) => sendMessage(event)} className="flex items-end gap-3">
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
            </>
          )}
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
            setSettingsPageOpen(true);
            setMobileDrawerOpen(false);
          }}
          className="mt-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-900 bg-white text-slate-700"
          aria-label="Open settings"
        >
          <GearIcon />
        </button>
      </aside>

    </div>
  );
}
