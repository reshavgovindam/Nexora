import { z } from "zod";
import { resolveModel } from "./models.js";
import { resolveProvider } from "./providers/config.js";
import { streamGroq } from "./providers/groq-stream.js";
import { intelligenceProfiles, type IntelligenceProfile } from "./profiles.js";
import type { ChatMessage } from "./chat.js";

const chunkSchema = z.object({
  model: z.string(),
  message: z.object({
    role: z.literal("assistant"),
    content: z.string()
  }),
  done: z.boolean(),
  done_reason: z.string().optional()
});

export async function* streamChat(
  profile: IntelligenceProfile,
  messages: ChatMessage[],
  knowledge = "",
  signal?: AbortSignal
): AsyncGenerator<string> {
  if (!Object.hasOwn(intelligenceProfiles, profile)) {
    throw new Error("Invalid profile");
  }

  z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(2000)
  }).strict()).min(1).max(13).parse(messages);

  if (messages.at(-1)?.role !== "user" ||
      knowledge.length > 6000) {
    throw new Error("Invalid conversation context");
  }

  const selected = intelligenceProfiles[profile];
  const timeout = AbortSignal.timeout(120000);

  const requestSignal = signal
    ? AbortSignal.any([signal, timeout])
    : timeout;

  requestSignal.throwIfAborted();

  if (resolveProvider() === "groq") {
    yield* streamGroq({
      messages: [
        {
          role: "system",
          content: selected.system + "\\n\\n" + knowledge
        },
        ...messages
      ],
      temperature: selected.temperature,
      maxTokens: 2048,
      signal: requestSignal
    });

    return;
  }

  const model = resolveModel(profile);

  const response = await fetch(
    "http://127.0.0.1:11434/api/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: signal
        ? AbortSignal.any([signal, timeout])
        : timeout,
      body: JSON.stringify({
        model,
        stream: true,
        keep_alive: "10m",
        messages: [
          {
            role: "system",
            content: selected.system + "\n\n" + knowledge
          },
          ...messages
        ],
        options: {
          temperature: selected.temperature,
          num_ctx: 8192,
          num_predict: 2048
        }
      })
    }
  );

  if (!response.ok || !response.body) {
    throw new Error("Streaming inference unavailable");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let pending = "";
  let output = "";
  let completed = false;
  let truncated = false;

  try {
    while (true) {
      const { value, done } = await reader.read();

      buffer += decoder.decode(value, { stream: !done });

      if (buffer.length > 65536) {
        throw new Error("Stream buffer exceeded limit");
      }

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      if (done && buffer.trim()) {
        lines.push(buffer);
        buffer = "";
      }

      for (const line of lines) {
        if (!line.trim()) continue;

        if (completed) {
          throw new Error("Unexpected trailing stream data");
        }

        const chunk = chunkSchema.parse(JSON.parse(line));

        if (chunk.model !== model) {
          throw new Error("Unexpected model");
        }

        output += chunk.message.content;
        pending += chunk.message.content;

        if (output.length > 20000 ||
            /<\/?think>/i.test(output)) {
          throw new Error("Invalid streamed output");
        }

        if (chunk.done) {
          if (
              !["stop", "length"].includes(chunk.done_reason ?? "") ||
              !output.trim()
          ) {
            throw new Error("Incomplete inference");
          }

          truncated = chunk.done_reason === "length";
          completed = true;
        }

        if (pending.length > 16) {
          yield pending.slice(0, -16);
          pending = pending.slice(-16);
        }
      }

      if (done) break;
    }

    if (!completed) {
      throw new Error("Stream interrupted");
    }

    if (pending) yield pending;

    if (truncated) {
      yield "\n\n*Response reached the generation limit. Ask me to continue for more detail.*";
    }

  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
