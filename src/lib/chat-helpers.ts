import type { AttachmentItem, Conversation } from "@/types/chat";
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

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isTextFile(file: File) {
  if (file.type.startsWith("text/")) {
    return true;
  }

  const textExt = [".md", ".txt", ".json", ".csv", ".yaml", ".yml", ".xml", ".ts", ".tsx", ".js", ".jsx", ".py", ".java", ".go", ".rs", ".sql", ".css", ".html"];
  const fileName = file.name.toLowerCase();
  return textExt.some((ext) => fileName.endsWith(ext));
}

// Read selected attachments. For now we only parse text-like files.
export async function readAttachment(file: File): Promise<AttachmentItem> {
  const item: AttachmentItem = {
    id: createId(),
    name: file.name,
    type: file.type || "unknown",
    size: file.size,
  };

  if (isTextFile(file)) {
    const rawText = await file.text();
    item.extractedText = rawText.slice(0, 12000);
  }

  return item;
}

// Merge prompt + attachment content into one user message for model input.
export function buildUserContent(input: string, attachments: AttachmentItem[]) {
  if (attachments.length === 0) {
    return input;
  }

  const attachmentText = attachments
    .map((file) => {
      const header = `[附件] ${file.name} (${file.type}, ${formatFileSize(file.size)})`;
      if (!file.extractedText) {
        return `${header}\n无法提取文本内容，请仅基于文件元信息回答。`;
      }
      return `${header}\n${file.extractedText}`;
    })
    .join("\n\n");

  return `${input}\n\n---\n以下是本次上传的附件内容，请结合附件回答：\n${attachmentText}`;
}
