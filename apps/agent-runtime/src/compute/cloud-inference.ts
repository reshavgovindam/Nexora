import { z } from "zod";
import { performance } from "node:perf_hooks";

import { requestGroq } from "../intelligence/providers/groq.js";
import { resolveGroqModel } from "../intelligence/providers/config.js";
import { readBoundedResponse } from "../intelligence/chat.js";

const responseSchema = z.object({
  model: z.string(),
  choices: z.array(z.object({
    index: z.literal(0),
    finish_reason: z.literal("stop"),
    message: z.object({
      role: z.literal("assistant"),
      content: z.string().trim().min(1).max(20000)
    })
  })).length(1),
  usage: z.object({
    prompt_tokens: z.number().int().nonnegative(),
    completion_tokens: z.number().int().positive().max(1024),
    completion_time: z.number().positive(),
    total_time: z.number().positive()
  })
});

export async function runCloudInference(prompt: string) {
  if (!prompt.trim() || prompt.length > 10000) {
    throw new Error("Invalid inference prompt");
  }

  const start = performance.now();
  const signal = AbortSignal.timeout(120000);
  const model = resolveGroqModel();

  const response = await requestGroq({
    messages: [
      {
        role: "system",
        content: [
          "You are Nova, Nexora's analytical specialist.",
          "Provide accurate and technically careful analysis.",
          "Disclose assumptions and limitations.",
          "Never invent sources or completed actions.",
          "Never authorize financial transactions."
        ].join(" ")
      },
      { role: "user", content: prompt }
    ],
    temperature: 0,
    maxTokens: 1024,
    signal
  });

  const result = responseSchema.parse(
    await readBoundedResponse(response, signal)
  );

  signal.throwIfAborted();

  if (result.model !== model) {
    throw new Error("Unexpected cloud inference model");
  }

  const output = result.choices[0]!.message.content;
  const usage = result.usage;

  if (/<\/?think>/i.test(output)) {
    throw new Error("Unexpected reasoning markup");
  }

  if (usage.completion_time > usage.total_time) {
    throw new Error("Invalid cloud inference timing");
  }

  return {
    model: result.model,
    output,
    metrics: {
      wallTimeMs: performance.now() - start,
      totalTimeMs: usage.total_time * 1000,
      loadTimeMs: null,
      promptTokens: usage.prompt_tokens,
      generatedTokens: usage.completion_tokens,
      generationTimeMs: usage.completion_time * 1000,
      tokensPerSecond:
        usage.completion_tokens / usage.completion_time
    }
  };
}
