import {
  describe, it, expect, vi, afterEach
} from "vitest";

import { streamChat } from "../src/intelligence/stream.js";

const model = "openai/gpt-oss-20b";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function event(
  content: string,
  finish: string | null = null,
  responseModel = model
) {
  return "data: " + JSON.stringify({
    model: responseModel,
    choices: [{
      index: 0,
      delta: { content },
      finish_reason: finish
    }]
  }) + "\n\n";
}

const done = "data: [DONE]\n\n";

function mockStream(...parts: string[]) {
  vi.stubEnv("NEXORA_AI_PROVIDER", "groq");
  vi.stubEnv("GROQ_API_KEY", "gsk_test_only");
  vi.stubEnv("GROQ_MODEL", model);

  const encoder = new TextEncoder();

  const mock = vi.fn().mockResolvedValue(
    new Response(new ReadableStream({
      start(controller) {
        for (const part of parts) {
          controller.enqueue(encoder.encode(part));
        }
        controller.close();
      }
    }), {
      headers: {
        "Content-Type": "text/event-stream"
      }
    })
  );

  vi.stubGlobal("fetch", mock);

  return mock;
}

async function collect(signal?: AbortSignal) {
  let output = "";

  for await (const text of streamChat(
    "nexora",
    [{ role: "user", content: "Hello" }],
    "",
    signal
  )) {
    output += text;
  }

  return output;
}

describe("Cloud streaming intelligence", () => {
  it("reconstructs cloud responses", async () => {
    const mock = mockStream(
      event("Hello "),
      event("from Nexora!"),
      event("", "stop"),
      done
    );

    expect(await collect()).toBe("Hello from Nexora!");

    expect(mock.mock.calls[0][0]).toBe(
      "https://api.groq.com/openai/v1/chat/completions"
    );

    const body = JSON.parse(mock.mock.calls[0][1].body);

    expect(body.stream).toBe(true);
    expect(body.model).toBe(model);
  });

  it("handles fragmented SSE events", async () => {
    const data = event("Hello", "stop") + done;

    mockStream(
      data.slice(0, 7),
      data.slice(7, 25),
      data.slice(25)
    );

    expect(await collect()).toBe("Hello");
  });

  it("handles multiple events in one chunk", async () => {
    mockStream(
      event("Hello ") +
      event("world", "stop") +
      done
    );

    expect(await collect()).toBe("Hello world");
  });

  it("rejects missing completion markers", async () => {
    mockStream(event("Unfinished", "stop"));

    await expect(collect()).rejects.toThrow(
      "Cloud stream interrupted"
    );
  });

  it("rejects premature completion", async () => {
    mockStream(event("Unfinished"), done);

    await expect(collect()).rejects.toThrow(
      "Incomplete cloud inference"
    );
  });

  it("rejects unexpected models", async () => {
    mockStream(
      event("Hello", "stop", "unknown"),
      done
    );

    await expect(collect()).rejects.toThrow(
      "Unexpected cloud model"
    );
  });

  it("rejects hidden reasoning markup", async () => {
    mockStream(
      event("<thi"),
      event("nk>Private reasoning</think>", "stop"),
      done
    );

    await expect(collect()).rejects.toThrow(
      "Invalid streamed output"
    );
  });

  it("rejects excessive output", async () => {
    mockStream(
      event("x".repeat(20001), "stop"),
      done
    );

    await expect(collect()).rejects.toThrow(
      "Invalid streamed output"
    );
  });

  it("rejects malformed JSON", async () => {
    mockStream("data: invalid-json\n\n");

    await expect(collect()).rejects.toThrow();
  });

  it("rejects unsupported completion reasons", async () => {
    mockStream(event("Hello", "tool_calls"), done);

    await expect(collect()).rejects.toThrow(
      "Incomplete cloud inference"
    );
  });

  it("rejects trailing content", async () => {
    mockStream(
      event("Finished", "stop"),
      done,
      event("Unexpected")
    );

    await expect(collect()).rejects.toThrow(
      "Unexpected trailing stream data"
    );
  });

  it("identifies truncated responses", async () => {
    mockStream(
      event("Partial explanation", "length"),
      done
    );

    expect(await collect()).toContain("generation limit");
  });

  it("rejects cancelled requests", async () => {
    const mock = mockStream(
      event("Hello", "stop"),
      done
    );

    const controller = new AbortController();
    controller.abort();

    await expect(
      collect(controller.signal)
    ).rejects.toThrow();

    expect(mock).not.toHaveBeenCalled();
  });

  it("does not expose separate reasoning fields", async () => {
    mockStream(
      "data: " + JSON.stringify({
        model,
        choices: [{
          index: 0,
          delta: {
            reasoning: "Private reasoning",
            content: "Final answer"
          },
          finish_reason: "stop"
        }]
      }) + "\n\n",
      done
    );

    expect(await collect()).toBe("Final answer");
  });
});
