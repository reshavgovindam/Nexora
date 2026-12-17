import {
  describe, it, expect, vi, afterEach
} from "vitest";

import { streamChat } from "../src/intelligence/stream.js";
import { streamConversation } from "../src/conversation/respond.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function chunk(
  content: string,
  done = false,
  reason = "stop",
  model = "qwen2.5:3b"
) {
  return JSON.stringify({
    model,
    message: { role: "assistant", content },
    done,
    ...(done ? { done_reason: reason } : {})
  }) + "\n";
}

function mockStream(...parts: string[]) {
  const encoder = new TextEncoder();

  const response = new Response(
    new ReadableStream({
      start(controller) {
        for (const part of parts) {
          controller.enqueue(encoder.encode(part));
        }
        controller.close();
      }
    })
  );

  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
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

describe("Streaming intelligence", () => {
  it("reconstructs a complete response", async () => {
    mockStream(
      chunk("Hello "),
      chunk("from Nexora!"),
      chunk("", true)
    );

    expect(await collect()).toBe("Hello from Nexora!");
  });

  it("handles fragmented JSON", async () => {
    const data = chunk("Hello Nexora", true);

    mockStream(
      data.slice(0, 10),
      data.slice(10, 25),
      data.slice(25)
    );

    expect(await collect()).toBe("Hello Nexora");
  });

  it("handles multiple events in one chunk", async () => {
    mockStream(
      chunk("Hello ") +
      chunk("world") +
      chunk("", true)
    );

    expect(await collect()).toBe("Hello world");
  });

  it("handles split UTF-8 characters", async () => {
    const bytes = new TextEncoder().encode(
      chunk("Hello \u{1F30D}", true)
    );

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(new ReadableStream({
        start(controller) {
          for (const byte of bytes) {
            controller.enqueue(Uint8Array.of(byte));
          }
          controller.close();
        }
      }))
    ));

    expect(await collect()).toBe("Hello \u{1F30D}");
  });

  it("preserves token-limited responses", async () => {
    mockStream(
      chunk("Partial explanation"),
      chunk("", true, "length")
    );

    const result = await collect();

    expect(result).toContain("Partial explanation");
    expect(result).toContain("generation limit");
  });

  it("rejects missing completion events", async () => {
    mockStream(chunk("Unfinished answer"));

    await expect(collect()).rejects.toThrow(
      "Stream interrupted"
    );
  });

  it("rejects unknown completion reasons", async () => {
    mockStream(chunk("Answer", true, "unknown"));

    await expect(collect()).rejects.toThrow(
      "Incomplete inference"
    );
  });

  it("rejects malformed JSON", async () => {
    mockStream("invalid-json\n");

    await expect(collect()).rejects.toThrow();
  });

  it("rejects unexpected models", async () => {
    mockStream(
      chunk("Answer", true, "stop", "unknown-model")
    );

    await expect(collect()).rejects.toThrow(
      "Unexpected model"
    );
  });

  it("rejects empty completed responses", async () => {
    mockStream(chunk("", true));

    await expect(collect()).rejects.toThrow(
      "Incomplete inference"
    );
  });

  it("rejects hidden reasoning tags across chunks", async () => {
    mockStream(
      chunk("<thi"),
      chunk("nk>Private reasoning</think>"),
      chunk("", true)
    );

    await expect(collect()).rejects.toThrow(
      "Invalid streamed output"
    );
  });

  it("rejects excessive output", async () => {
    mockStream(chunk("a".repeat(20001), true));

    await expect(collect()).rejects.toThrow(
      "Invalid streamed output"
    );
  });

  it("rejects data after completion", async () => {
    mockStream(
      chunk("Finished", true),
      chunk("Unexpected")
    );

    await expect(collect()).rejects.toThrow(
      "Unexpected trailing stream data"
    );
  });

  it("propagates cancellation to inference", async () => {
    const controller = new AbortController();

    vi.stubGlobal("fetch", vi.fn().mockImplementation(
      (_url, options) => new Promise((_resolve, reject) => {
        const signal = options.signal as AbortSignal;

        signal.addEventListener("abort", () => {
          reject(signal.reason);
        }, { once: true });
      })
    ));

    const result = collect(controller.signal);
    const assertion = expect(result).rejects.toThrow();

    controller.abort();

    await assertion;
  });

  it("rejects cancelled conversations before inference", async () => {
    const controller = new AbortController();
    controller.abort();

    const mock = vi.fn();
    vi.stubGlobal("fetch", mock);

    const iterator = streamConversation(
      { message: "Hello" },
      controller.signal
    );

    await expect(iterator.next()).rejects.toThrow();
    expect(mock).not.toHaveBeenCalled();
  });
});
