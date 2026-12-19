import {
  describe, it, expect, vi, afterEach
} from "vitest";

import { runInference } from "../src/compute/inference.js";
import { verifyInference } from "../src/compute/verification.js";

const model = "openai/gpt-oss-20b";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function response() {
  return {
    model,
    choices: [{
      index: 0,
      finish_reason: "stop",
      message: {
        role: "assistant",
        content: "Verified test output."
      }
    }],
    usage: {
      prompt_tokens: 100,
      completion_tokens: 200,
      completion_time: 0.25,
      total_time: 0.4
    }
  };
}

function mock(data: unknown, status = 200) {
  vi.stubEnv("NEXORA_AI_PROVIDER", "groq");
  vi.stubEnv("GROQ_API_KEY", "gsk_test_only");
  vi.stubEnv("GROQ_MODEL", model);

  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
    new Response(JSON.stringify(data), {
      status,
      headers: {
        "Content-Type": "application/json"
      }
    })
  ));
}

async function artifact() {
  mock(response());

  const result = await runInference("Test objective");

  return {
    service: "nova-inference",
    provider: "Nova",
    model: result.model,
    prompt: "Test objective",
    output: result.output,
    metrics: result.metrics,
    generatedAt: new Date().toISOString()
  };
}

describe("Cloud compute security", () => {
  it("accepts valid cloud inference", async () => {
    mock(response());

    const result = await runInference("Test objective");

    expect(result.model).toBe(model);
    expect(result.metrics.loadTimeMs).toBeNull();
    expect(result.metrics.tokensPerSecond).toBe(800);
    expect(result.metrics.generationTimeMs).toBe(250);
  });

  it("accepts valid cloud artifacts", async () => {
    const data = await artifact();

    expect(
      verifyInference(JSON.stringify(data)).model
    ).toBe(model);
  });

  it("rejects unexpected models", async () => {
    mock({ ...response(), model: "unknown" });

    await expect(
      runInference("Test objective")
    ).rejects.toThrow();
  });

  it("rejects incomplete inference", async () => {
    const data = response();
    data.choices[0]!.finish_reason = "length";
    mock(data);

    await expect(
      runInference("Test objective")
    ).rejects.toThrow();
  });

  it("rejects reasoning markup", async () => {
    const data = response();
    data.choices[0]!.message.content =
      "<think>Private reasoning</think>";
    mock(data);

    await expect(
      runInference("Test objective")
    ).rejects.toThrow();
  });

  it("rejects impossible timing", async () => {
    const data = response();
    data.usage.completion_time = 2;
    mock(data);

    await expect(
      runInference("Test objective")
    ).rejects.toThrow();
  });

  it("rejects excessive token counts", async () => {
    const data = response();
    data.usage.completion_tokens = 2048;
    mock(data);

    await expect(
      runInference("Test objective")
    ).rejects.toThrow();
  });

  it("rejects missing usage metrics", async () => {
    const { usage, ...data } = response();
    mock(data);

    await expect(
      runInference("Test objective")
    ).rejects.toThrow();
  });

  it("rejects fabricated loading metrics", async () => {
    const data = await artifact();

    const invalid = {
      ...data,
      metrics: {
        ...data.metrics,
        loadTimeMs: 50
      }
    };

    expect(() =>
      verifyInference(JSON.stringify(invalid))
    ).toThrow();
  });

  it("rejects inconsistent throughput", async () => {
    const data = await artifact();
    data.metrics.tokensPerSecond = 999999;

    expect(() =>
      verifyInference(JSON.stringify(data))
    ).toThrow();
  });

  it("fails safely when cloud inference is unavailable", async () => {
    mock({}, 503);

    await expect(
      runInference("Test objective")
    ).rejects.toThrow();
  });

  it("rejects empty inference output", async () => {
    const data = response();
    data.choices[0]!.message.content = "";
    mock(data);

    await expect(
      runInference("Test objective")
    ).rejects.toThrow();
  });
});
