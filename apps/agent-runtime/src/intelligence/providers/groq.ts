import { z } from "zod";

import {
  requireGroqKey,
  resolveGroqModel
} from "./config.js";

import {
  readBoundedResponse
} from "../chat.js";

type ProviderMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type GroqOptions = {
  messages: ProviderMessage[];
  temperature: number;
  maxTokens: number;
  format?: "json" | Record<string, unknown>;
  signal: AbortSignal;
};

const responseSchema = z.object({
  model: z.string(),
  choices: z.array(z.object({
    index: z.literal(0),
    finish_reason: z.literal("stop"),
    message: z.object({
      role: z.literal("assistant"),
      content: z.string().trim().min(1).max(20000)
    })
  })).length(1)
});

export async function requestGroq(
  options: GroqOptions,
  stream = false
): Promise<Response> {
  options.signal.throwIfAborted();

  const model = resolveGroqModel();
  const key = requireGroqKey();

  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      redirect: "error",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
        "User-Agent": "Nexora/1.0"
      },
      signal: options.signal,
      body: JSON.stringify({
        model,
        messages: options.messages,
        temperature: options.temperature,
        max_completion_tokens: options.maxTokens,
        reasoning_effort: "low",
        stream,
        ...(options.format
          ? {
              response_format: {
                type: "json_object"
              }
            }
          : {})
      })
    }
  );

  if (!response.ok) {
    await response.body?.cancel().catch(() => {});

    if (response.status === 429) {
      throw new Error("Cloud AI usage limit reached");
    }

    throw new Error(
      `Cloud AI request failed: ${response.status}`
    );
  }

  return response;
}

export async function groqChat(options: GroqOptions) {
  const model = resolveGroqModel();

  const response = await requestGroq(options);

  const result = responseSchema.parse(
    await readBoundedResponse(
      response,
      options.signal
    )
  );

  options.signal.throwIfAborted();

  if (result.model !== model) {
    throw new Error("Unexpected cloud inference model");
  }

  const output = result.choices[0]!.message.content;

  if (/<\/?think>/i.test(output)) {
    throw new Error("Unexpected reasoning markup");
  }

  if (options.format) {
    const parsed: unknown = JSON.parse(output);

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      throw new Error("Expected structured JSON object");
    }
  }

  return {
    model: result.model,
    output
  };
}
