import type { ChatMessage } from "./chat.js";

export interface ConversationContext {
  recentMessages: ChatMessage[];
  userName: string | null;
}

export function buildConversationContext(
  history: ChatMessage[],
  message: string
): ConversationContext {
  let userName: string | null = null;

  const messages: ChatMessage[] = [
    ...history,
    { role: "user", content: message }
  ];

  for (const turn of messages) {
    if (turn.role !== "user") continue;

    const match = turn.content.trim().match(
      /^(?:my name is|call me)\s+([\p{L}][\p{L}'-]*(?: [\p{L}][\p{L}'-]*){0,2})[.!]?$/iu
    );

    if (match) {
      userName = match[1];
    }
  }

  return {
    userName,
    recentMessages: history.slice(-4)
  };
}

export function selectRecentMessages(
  history: ChatMessage[],
  message: string,
  maxBytes = 10000
): ChatMessage[] {
  const selected: ChatMessage[] = [
    { role: "user", content: message }
  ];

  const recent = history.slice(-12);

  for (let i = recent.length - 1; i >= 0;) {
    const turn = recent[i];

    const group =
      turn.role === "assistant" &&
      i > 0 &&
      recent[i - 1].role === "user"
        ? recent.slice(i - 1, i + 1)
        : [turn];

    const candidate = [...group, ...selected];

    if (
      Buffer.byteLength(
        JSON.stringify(candidate),
        "utf8"
      ) > maxBytes
    ) break;

    selected.unshift(...group);
    i -= group.length;
  }

  return selected;
}
