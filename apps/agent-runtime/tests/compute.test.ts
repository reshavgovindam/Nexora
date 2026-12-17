import {
  describe, it, expect, vi, afterEach
} from "vitest";

import {
  runInference
} from "../src/compute/inference.js";

const response = {
  model: "qwen2.5:3b",
  response: "Generated AI output",
  done: true,
  done_reason: "stop",
  total_duration: 2000000000,
  load_duration: 1000000,
  prompt_eval_count: 40,
  prompt_eval_duration: 100000000,
  eval_count: 100,
  eval_duration: 1800000000
};

function mockResponse(
  data: unknown = response,
  status = 200
) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(data), {
        status,
        headers: {
          "Content-Type": "application/json"
        }
      })
    )
  );
}

describe("Nova compute engine", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns model inference output", async () => {
    mockResponse();

    const result = await runInference(
      "Explain decentralized computing"
    );

    expect(result.output).toBe(
      response.response
    );

    expect(result.model).toBe("qwen2.5:3b");
  });

  it("calculates actual token throughput", async () => {
    mockResponse();

    const result = await runInference("Test");

    expect(
      result.metrics.tokensPerSecond
    ).toBeCloseTo(55.5556, 3);
  });

  it("converts nanoseconds to milliseconds", async () => {
    mockResponse();

    const result = await runInference("Test");

    expect(result.metrics.totalTimeMs)
      .toBe(2000);

    expect(result.metrics.loadTimeMs)
      .toBe(1);

    expect(result.metrics.generationTimeMs)
      .toBe(1800);
  });

  it("rejects empty prompts", async () => {
    await expect(
      runInference("   ")
    ).rejects.toThrow("Invalid inference prompt");
  });

  it("rejects oversized prompts", async () => {
    await expect(
      runInference("a".repeat(10001))
    ).rejects.toThrow("Invalid inference prompt");
  });

  it("rejects unavailable inference services", async () => {
    mockResponse({}, 503);

    await expect(
      runInference("Test")
    ).rejects.toThrow("Inference failed: 503");
  });

  it("rejects incomplete inference responses", async () => {
    mockResponse({
      ...response,
      done: false
    });

    await expect(
      runInference("Test")
    ).rejects.toThrow();
  });

  it("rejects zero generation duration", async () => {
    mockResponse({
      ...response,
      eval_duration: 0
    });

    await expect(
      runInference("Test")
    ).rejects.toThrow();
  });

  it("rejects invalid token counts", async () => {
    mockResponse({
      ...response,
      eval_count: -1
    });

    await expect(
      runInference("Test")
    ).rejects.toThrow();
  });

  it("handles disconnected inference servers", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(
        new Error("Connection refused")
      )
    );

    await expect(
      runInference("Test")
    ).rejects.toThrow("Connection refused");
  });
});

describe("Inference output quality", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects truncated generation", async () => {
    mockResponse({
      ...response,
      done_reason: "length"
    });

    await expect(
      runInference("Test")
    ).rejects.toThrow("Incomplete inference");
  });

  it("rejects empty generated output", async () => {
    mockResponse({
      ...response,
      response: "   "
    });

    await expect(
      runInference("Test")
    ).rejects.toThrow("Empty inference output");
  });

  it("rejects missing completion reason", async () => {
    const { done_reason, ...incomplete } = response;

    mockResponse(incomplete);

    await expect(
      runInference("Test")
    ).rejects.toThrow();
  });
});
