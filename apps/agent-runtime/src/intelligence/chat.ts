import { resolveModel } from "./models.js";
import { resolveProvider } from "./providers/config.js";
import { groqChat } from "./providers/groq.js";
import { z } from "zod";
import {
  intelligenceProfiles,
  type IntelligenceProfile
} from "./profiles.js";

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(2000)
}).strict();

const responseSchema = z.object({
  model: z.string(),
  message: z.object({
    role: z.literal("assistant"),
    content: z.string().trim().min(1).max(20000)
  }),
  done: z.literal(true),
  done_reason: z.literal("stop")
});

export type ChatMessage = z.infer<typeof messageSchema>;

export const MAX_AI_RESPONSE_BYTES = 256 * 1024;

export async function readBoundedResponse(
  response: Response,
  signal?: AbortSignal
): Promise<unknown> {
  signal?.throwIfAborted();

  if (!response.body) {
    throw new Error("Missing AI response body");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  const cancel = () => {
    void reader.cancel().catch(() => {});
  };

  signal?.addEventListener("abort", cancel, { once: true });

  try {
    signal?.throwIfAborted();

    const declared = Number(
      response.headers.get("content-length") ?? 0
    );

    if (declared > MAX_AI_RESPONSE_BYTES) {
      throw new Error("AI response exceeds byte limit");
    }

    while (true) {
      signal?.throwIfAborted();

      const { done, value } = await reader.read();

      signal?.throwIfAborted();

      if (done) break;

      size += value.byteLength;

      if (size > MAX_AI_RESPONSE_BYTES) {
        throw new Error("AI response exceeds byte limit");
      }

      chunks.push(value);
    }

    return JSON.parse(
      new TextDecoder("utf-8", {
        fatal: true
      }).decode(Buffer.concat(chunks))
    );
  } finally {
    signal?.removeEventListener("abort", cancel);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function runChat(
  profile: IntelligenceProfile,
  messages: ChatMessage[],
  knowledge = "",
  format?: "json" | Record<string, unknown>,
  timeoutMs = 120000,
  signal?: AbortSignal,
  documentMode = false
) {
  const selected = intelligenceProfiles[profile];

  if (!Object.hasOwn(intelligenceProfiles, profile) || !selected) {
    throw new Error("Unknown intelligence profile");
  }

  const inputSchema = documentMode
    ? messageSchema.extend({
        content: z.string().trim().min(1).max(14000)
      })
    : messageSchema;

  if (
    documentMode &&
    (profile !== "nova" || messages.length !== 1)
  ) {
    throw new Error("Invalid document inference context");
  }

  const validated = z.array(inputSchema)
    .min(1).max(13).parse(messages);

  if (validated.at(-1)?.role !== "user") {
    throw new Error("Expected a final user message");
  }

  if (knowledge.length > 6000) {
    throw new Error("System knowledge exceeds limit");
  }

  signal?.throwIfAborted();

  const requestSignal = signal
    ? AbortSignal.any([
        signal, AbortSignal.timeout(timeoutMs)
      ])
    : AbortSignal.timeout(timeoutMs);

  if (resolveProvider() === "groq") {
    return groqChat({
      messages: [
        {
          role: "system",
          content: [selected.system, knowledge].join("\n\n")
        },
        ...validated
      ],
      temperature: selected.temperature,
      maxTokens: 1024,
      ...(format ? { format } : {}),
      signal: requestSignal
    });
  }

  const model = resolveModel(profile);

  const response = await fetch(
    "http://127.0.0.1:11434/api/chat",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      signal: requestSignal,
      body: JSON.stringify({
        model,
        stream: false,
        ...(format ? { format } : {}),
        keep_alive: "10m",
        messages: [
          {
            role: "system",
            content: [
              selected.system,
              knowledge
            ].join("\n\n")
          },
          ...validated
        ],
        options: {
          temperature: selected.temperature,
          num_ctx: 8192,
          num_predict: 1024
        }
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      `Chat inference failed: ${response.status}`
    );
  }

  const result = responseSchema.parse(
    await readBoundedResponse(response, requestSignal)
  );

  requestSignal.throwIfAborted();

  if (result.model !== model) {
    throw new Error("Unexpected inference model");
  }

  if (/<\/?think>/i.test(result.message.content)) {
    throw new Error("Unexpected reasoning markup");
  }

  return {
    model: result.model,
    output: result.message.content
  };
}
