import {
  describe,
  it,
  expect,
  vi,
  afterEach
} from "vitest";

import {
  resolveProvider,
  resolveGroqModel,
  requireGroqKey
} from "../src/intelligence/providers/config.js";

import {
  groqChat
} from "../src/intelligence/providers/groq.js";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const model = "openai/gpt-oss-20b";

function options() {
  return {
    messages: [
      {
        role: "user" as const,
        content: "Hello Nexora"
      }
    ],
    temperature: 0.2,
    maxTokens: 1024,
    signal: AbortSignal.timeout(10000)
  };
}

function mockReply(
  content = "Hello!",
  responseModel = model,
  finishReason = "stop"
) {
  vi.stubEnv("GROQ_API_KEY", "gsk_test_only");

  const mock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({
      model: responseModel,
      choices: [{
        index: 0,
        finish_reason: finishReason,
        message: {
          role: "assistant",
          content
        }
      }]
    }))
  );

  vi.stubGlobal("fetch", mock);

  return mock;
}

describe("Cloud AI provider", () => {
  it("defaults to local Ollama", () => {
    vi.stubEnv("NEXORA_AI_PROVIDER", undefined);
    expect(resolveProvider()).toBe("ollama");
  });

  it("supports Groq configuration", () => {
    vi.stubEnv("NEXORA_AI_PROVIDER", "groq");
    expect(resolveProvider()).toBe("groq");
  });

  it("rejects unknown providers", () => {
    vi.stubEnv("NEXORA_AI_PROVIDER", "unknown");
    expect(() => resolveProvider()).toThrow();
  });

  it("rejects unapproved cloud models", () => {
    vi.stubEnv("GROQ_MODEL", "unknown");
    expect(() => resolveGroqModel()).toThrow();
  });

  it("rejects missing credentials", () => {
    vi.stubEnv("GROQ_API_KEY", undefined);
    expect(() => requireGroqKey()).toThrow();
  });

  it("returns validated cloud output", async () => {
    const mock = mockReply();

    await expect(
      groqChat(options())
    ).resolves.toEqual({
      model,
      output: "Hello!"
    });

    expect(mock.mock.calls[0][0]).toBe(
      "https://api.groq.com/openai/v1/chat/completions"
    );
  });

  it("rejects unexpected models", async () => {
    mockReply("Hello", "unknown");

    await expect(
      groqChat(options())
    ).rejects.toThrow("Unexpected cloud inference model");
  });

  it("rejects incomplete output", async () => {
    mockReply("Incomplete", model, "length");

    await expect(
      groqChat(options())
    ).rejects.toThrow();
  });

  it("rejects reasoning markup", async () => {
    mockReply("<think>Hidden reasoning</think>");

    await expect(
      groqChat(options())
    ).rejects.toThrow("Unexpected reasoning markup");
  });

  it("accepts structured JSON", async () => {
    mockReply('{"intent":"casual"}');

    const result = await groqChat({
      ...options(),
      format: "json"
    });

    expect(JSON.parse(result.output)).toEqual({
      intent: "casual"
    });
  });

  it("rejects invalid structured output", async () => {
    mockReply("Not JSON");

    await expect(
      groqChat({
        ...options(),
        format: "json"
      })
    ).rejects.toThrow();
  });

  it("handles provider rate limits", async () => {
    vi.stubEnv("GROQ_API_KEY", "gsk_test_only");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("Rate limited", {
          status: 429
        })
      )
    );

    await expect(
      groqChat(options())
    ).rejects.toThrow("Cloud AI usage limit reached");
  });

  it("rejects cancelled requests", async () => {
    const mock = mockReply();
    const controller = new AbortController();

    controller.abort();

    await expect(
      groqChat({
        ...options(),
        signal: controller.signal
      })
    ).rejects.toThrow();

    expect(mock).not.toHaveBeenCalled();
  });
});
