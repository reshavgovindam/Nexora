import { z } from "zod";
import { resolveProvider } from "../intelligence/providers/config.js";
import { runCloudInference } from "./cloud-inference.js";
import { performance } from "node:perf_hooks";

const responseSchema = z.object({
  model: z.string(),
  response: z.string(),
  done: z.literal(true),
  done_reason: z.string(),

  total_duration: z.number().positive(),
  load_duration: z.number().nonnegative(),
  prompt_eval_count: z.number().int().nonnegative(),
  prompt_eval_duration: z.number().nonnegative(),
  eval_count: z.number().int().positive(),
  eval_duration: z.number().positive()
});

export async function runInference(prompt: string) {
  if (!prompt.trim() || prompt.length > 10000) {
    throw new Error("Invalid inference prompt");
  }

  if (resolveProvider() === "groq") {
    return runCloudInference(prompt);
  }

  const start = performance.now();

  const response = await fetch(
    "http://127.0.0.1:11434/api/generate",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      signal: AbortSignal.timeout(120000),
      body: JSON.stringify({
        model: "qwen2.5:3b",
        prompt,
        stream: false,
        keep_alive: "10m",
        options: {
          temperature: 0,
          num_ctx: 4096,
          num_predict: 1024
        }
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      `Inference failed: ${response.status}`
    );
  }

  const result = responseSchema.parse(
    await response.json()
  );

  if (result.done_reason !== "stop") {
    throw new Error(
      `Incomplete inference: ${result.done_reason}`
    );
  }

  if (!result.response.trim()) {
    throw new Error("Empty inference output");
  }

  const wallTimeMs = performance.now() - start;

  return {
    model: result.model,
    output: result.response,
    metrics: {
      wallTimeMs,
      totalTimeMs: result.total_duration / 1e6,
      loadTimeMs: result.load_duration / 1e6,
      promptTokens: result.prompt_eval_count,
      generatedTokens: result.eval_count,
      generationTimeMs: result.eval_duration / 1e6,
      tokensPerSecond:
        result.eval_count /
        (result.eval_duration / 1e9)
    }
  };
}
