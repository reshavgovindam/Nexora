import { describe, it, expect } from "vitest";
import { verifyInference } from "../src/compute/verification.js";

const valid = {
  service: "nova-inference",
  provider: "Nova",
  model: "qwen2.5:3b",
  prompt: "Evaluate payment architecture",
  output: "A structured technical analysis.",
  metrics: {
    wallTimeMs: 2200,
    totalTimeMs: 2100,
    loadTimeMs: 10,
    promptTokens: 20,
    generatedTokens: 100,
    generationTimeMs: 2000,
    tokensPerSecond: 50
  },
  generatedAt: "2026-12-15T12:39:04.539Z"
};

describe("Inference artifact verification", () => {
  it("accepts valid inference metrics", () => {
    expect(
      verifyInference(JSON.stringify(valid))
    ).toEqual(valid);
  });

  it("rejects empty output", () => {
    expect(() => verifyInference(JSON.stringify({
      ...valid,
      output: " "
    }))).toThrow();
  });

  it("rejects unsupported models", () => {
    expect(() => verifyInference(JSON.stringify({
      ...valid,
      model: "unknown"
    }))).toThrow();
  });

  it("rejects incorrect throughput", () => {
    expect(() => verifyInference(JSON.stringify({
      ...valid,
      metrics: {
        ...valid.metrics,
        tokensPerSecond: 500
      }
    }))).toThrow("Inference throughput mismatch");
  });

  it("rejects impossible timing", () => {
    expect(() => verifyInference(JSON.stringify({
      ...valid,
      metrics: {
        ...valid.metrics,
        totalTimeMs: 100
      }
    }))).toThrow("Invalid inference timing");
  });

  it("rejects excessive token generation", () => {
    expect(() => verifyInference(JSON.stringify({
      ...valid,
      metrics: {
        ...valid.metrics,
        generatedTokens: 2048
      }
    }))).toThrow();
  });

  it("rejects invalid provider identity", () => {
    expect(() => verifyInference(JSON.stringify({
      ...valid,
      provider: "Echo"
    }))).toThrow();
  });

  it("rejects malformed artifact content", () => {
    expect(() => verifyInference("invalid JSON"))
      .toThrow();
  });
});
