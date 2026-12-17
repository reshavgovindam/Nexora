import { describe, expect, it } from "vitest";

import {
  readBoundedResponse,
  MAX_AI_RESPONSE_BYTES,
  runChat
} from "../src/intelligence/chat.js";

describe("AI response security", () => {
  it("accepts bounded valid JSON", async () => {
    await expect(
      readBoundedResponse(new Response('{"valid":true}'))
    ).resolves.toEqual({ valid: true });
  });

  it("rejects oversized declared responses", async () => {
    const response = new Response("{}", {
      headers: {
        "content-length":
          String(MAX_AI_RESPONSE_BYTES + 1)
      }
    });

    await expect(
      readBoundedResponse(response)
    ).rejects.toThrow("AI response exceeds byte limit");
  });

  it("rejects oversized streamed responses", async () => {
    const response = new Response(
      new Uint8Array(MAX_AI_RESPONSE_BYTES + 1)
    );

    await expect(
      readBoundedResponse(response)
    ).rejects.toThrow("AI response exceeds byte limit");
  });

  it("rejects malformed JSON", async () => {
    await expect(
      readBoundedResponse(new Response("{invalid"))
    ).rejects.toThrow();
  });

  it("rejects malformed UTF-8", async () => {
    await expect(
      readBoundedResponse(
        new Response(new Uint8Array([255, 255]))
      )
    ).rejects.toThrow();
  });

  it("rejects pre-cancelled response consumption", async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      readBoundedResponse(
        new Response("{}"),
        controller.signal
      )
    ).rejects.toThrow();
  });

  it("cancels an ongoing response read", async () => {
    const controller = new AbortController();
    let cancelled = false;

    const stream = new ReadableStream({
      cancel() {
        cancelled = true;
      }
    });

    const pending = readBoundedResponse(
      new Response(stream),
      controller.signal
    );

    const check = expect(pending).rejects.toThrow();

    controller.abort();
    await check;

    expect(cancelled).toBe(true);
  });

  it("rejects document mode for Atlas", async () => {
    await expect(
      runChat(
        "atlas",
        [{ role: "user", content: "Test" }],
        "",
        undefined,
        120000,
        undefined,
        true
      )
    ).rejects.toThrow("Invalid document inference context");
  });

  it("preserves ordinary chat message limits", async () => {
    await expect(
      runChat(
        "nova",
        [{ role: "user", content: "x".repeat(2001) }]
      )
    ).rejects.toThrow();
  });

  it("rejects excessive document context", async () => {
    await expect(
      runChat(
        "nova",
        [{ role: "user", content: "x".repeat(14001) }],
        "",
        undefined,
        120000,
        undefined,
        true
      )
    ).rejects.toThrow();
  });
});
