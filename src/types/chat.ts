export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
};

export type Conversation = {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
};

export type ChatSettings = {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  systemPrompt: string;
  deepThinking: boolean;
};

export type ModelConfiguration = {
  id: string;
  name: string;
  settings: ChatSettings;
  createdAt: number;
  updatedAt: number;
};

export const STORAGE_KEYS = {
  settings: "lets-chat-settings",
  modelConfigurations: "lets-chat-model-configurations",
  activeModelConfiguration: "lets-chat-active-model-configuration",
  modelOptions: "lets-chat-model-options",
  conversations: "lets-chat-conversations",
  activeConversation: "lets-chat-active-conversation",
} as const;

export const defaultSettings: ChatSettings = {
  provider: "openai",
  apiKey: "",
  model: "",
  baseUrl: "https://api.openai.com/v1",
  systemPrompt: "You are a helpful assistant.",
  deepThinking: false,
};

export function getWelcomeMessageContent(model: string) {
  if (model.trim()) {
    return `你好，我是 **Let's Chat**，你的 AI 小助手。现在可以直接开始提问啦。`;
  }

  return "你好，我是 **Let's Chat**，你的 AI 小助手。先点击左侧设置图标配置模型，再开始提问吧。";
}
