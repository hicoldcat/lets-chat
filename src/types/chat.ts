import type { ProviderId } from "@/lib/providers";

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

export type AttachmentItem = {
  id: string;
  name: string;
  type: string;
  size: number;
  extractedText?: string;
};

export type ChatSettings = {
  provider: ProviderId;
  apiKey: string;
  model: string;
  baseUrl: string;
  systemPrompt: string;
  deepThinking: boolean;
  smartSearch: boolean;
  mockMode: boolean;
};

export const STORAGE_KEYS = {
  settings: "lets-chat-settings",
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
  smartSearch: false,
  mockMode: false,
};

export function getWelcomeMessageContent(model: string) {
  if (model.trim()) {
    return `你好，我是 **Let's Chat**，你的 AI 小助手。现在可以直接开始提问啦。`;
  }

  return "你好，我是 **Let's Chat**，你的 AI 小助手。先点击左侧设置图标配置模型，再开始提问吧。";
}
