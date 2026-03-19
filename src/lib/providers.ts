export type ProviderId =
  | "openai"
  | "scnet"
  | "deepseek"
  | "siliconflow"
  | "moonshot"
  | "zhipu"
  | "dashscope"
  | "volcengine-ark"
  | "openrouter"
  | "custom";

export type ProviderConfig = {
  id: ProviderId;
  label: string;
  baseUrl: string;
  chatPath: string;
  modelsPath: string;
  authType: "bearer";
  supportsThinkingFlag: "reasoning_effort" | "enable_thinking";
  extraHeaders?: Record<string, string>;
};

// Central provider registry.
// Add new providers here to make UI + API routes adapt automatically.
export const PROVIDERS: ProviderConfig[] = [
  {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    chatPath: "/chat/completions",
    modelsPath: "/models",
    authType: "bearer",
    supportsThinkingFlag: "reasoning_effort",
  },
  {
    id: "scnet",
    label: "SCNet",
    baseUrl: "https://api.scnet.cn/api/llm/v1",
    chatPath: "/chat/completions",
    modelsPath: "/models",
    authType: "bearer",
    supportsThinkingFlag: "enable_thinking",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    chatPath: "/chat/completions",
    modelsPath: "/models",
    authType: "bearer",
    supportsThinkingFlag: "reasoning_effort",
  },
  {
    id: "siliconflow",
    label: "SiliconFlow",
    baseUrl: "https://api.siliconflow.cn/v1",
    chatPath: "/chat/completions",
    modelsPath: "/models",
    authType: "bearer",
    supportsThinkingFlag: "reasoning_effort",
  },
  {
    id: "moonshot",
    label: "Moonshot",
    baseUrl: "https://api.moonshot.cn/v1",
    chatPath: "/chat/completions",
    modelsPath: "/models",
    authType: "bearer",
    supportsThinkingFlag: "reasoning_effort",
  },
  {
    id: "zhipu",
    label: "Zhipu GLM",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    chatPath: "/chat/completions",
    modelsPath: "/models",
    authType: "bearer",
    supportsThinkingFlag: "reasoning_effort",
  },
  {
    id: "dashscope",
    label: "DashScope (Compatible)",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    chatPath: "/chat/completions",
    modelsPath: "/models",
    authType: "bearer",
    supportsThinkingFlag: "reasoning_effort",
  },
  {
    id: "volcengine-ark",
    label: "Volcengine Ark",
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    chatPath: "/chat/completions",
    modelsPath: "/models",
    authType: "bearer",
    supportsThinkingFlag: "reasoning_effort",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    chatPath: "/chat/completions",
    modelsPath: "/models",
    authType: "bearer",
    supportsThinkingFlag: "reasoning_effort",
    // OpenRouter recommends these extra attribution headers.
    extraHeaders: {
      "HTTP-Referer": "https://github.com/hicoldcat/lets-chat",
      "X-Title": "Let's Chat",
    },
  },
  {
    id: "custom",
    label: "Custom (OpenAI Compatible)",
    baseUrl: "",
    chatPath: "/chat/completions",
    modelsPath: "/models",
    authType: "bearer",
    supportsThinkingFlag: "reasoning_effort",
  },
];

export function getProviderConfig(provider: ProviderId) {
  return PROVIDERS.find((item) => item.id === provider) || PROVIDERS[0];
}

export function joinBaseUrl(baseUrl: string, path: string) {
  const normalized = baseUrl.replace(/\/$/, "");
  if (!path.startsWith("/")) {
    return `${normalized}/${path}`;
  }
  return `${normalized}${path}`;
}

export function buildProviderHeaders(provider: ProviderId, apiKey: string) {
  const config = getProviderConfig(provider);
  return {
    Authorization: `Bearer ${apiKey}`,
    ...(config.extraHeaders || {}),
  };
}
