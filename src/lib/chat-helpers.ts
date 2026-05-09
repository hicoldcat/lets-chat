import type { Conversation } from "@/types/chat";
import { getWelcomeMessageContent } from "@/types/chat";

export function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// Build a brand-new conversation with a welcome assistant message.
export function createConversation(title = "新会话", model = ""): Conversation {
  const now = Date.now();
  return {
    id: createId(),
    title,
    messages: [
      {
        id: "welcome",
        role: "assistant",
        content: getWelcomeMessageContent(model),
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}
