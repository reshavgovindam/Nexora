import { z } from "zod";

const payloadSchema = z.object({
  service: z.literal("nova-inference"),
  provider: z.literal("Nova"),
  model: z.enum(["qwen2.5:3b", "openai/gpt-oss-20b"]),
  prompt: z.string().trim().min(1).max(10000),
  output: z.string().trim().min(1).max(100000),
  metrics: z.object({
    wallTimeMs: z.number().positive(),
    totalTimeMs: z.number().positive(),
    loadTimeMs: z.number().nonnegative().nullable(),
    promptTokens: z.number().int().nonnegative(),
    generatedTokens: z.number().int().positive().max(1024),
    generationTimeMs: z.number().positive(),
    tokensPerSecond: z.number().positive()
  }).strict(),
  generatedAt: z.string().datetime()
}).strict();

export function verifyInference(content: string) {
  const result = payloadSchema.parse(JSON.parse(content));
  const m = result.metrics;

  if (
    (result.model === "qwen2.5:3b" && m.loadTimeMs === null) ||
    (result.model === "openai/gpt-oss-20b" && m.loadTimeMs !== null)
  ) {
    throw new Error("Invalid provider-specific metrics");
  }

  if (/<\/?think>/i.test(result.output)) {
    throw new Error("Unexpected reasoning markup");
  }

  const expected =
    m.generatedTokens / (m.generationTimeMs / 1000);

  if (Math.abs(expected - m.tokensPerSecond) > 0.01) {
    throw new Error("Inference throughput mismatch");
  }

  if (
    m.generationTimeMs > m.totalTimeMs ||
    (m.loadTimeMs !== null && m.loadTimeMs > m.totalTimeMs)
  ) {
    throw new Error("Invalid inference timing");
  }

  return result;
}
