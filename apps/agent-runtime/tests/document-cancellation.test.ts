import { describe, expect, it, vi } from "vitest";
import { extractIsolated } from "../src/documents/isolated.js";
import { runChat } from "../src/intelligence/chat.js";
import type {
  IntelligenceProfile
} from "../src/intelligence/profiles.js";

describe("Cancellation and AI security", () => {
  it("rejects pre-aborted extraction", async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      extractIsolated(
        "sample.txt",
        new TextEncoder().encode("Sample text"),
        controller.signal
      )
    ).rejects.toThrow();
  });

  it("terminates cancelled extraction", async () => {
    const controller = new AbortController();

    const pending = extractIsolated(
      "sample.txt",
      new TextEncoder().encode("Sample text"),
      controller.signal
    );

    const check = expect(pending).rejects.toThrow(/cancel/i);
    controller.abort();
    await check;
  });

  it.each(["constructor", "__proto__", "toString"])(
    "rejects invalid AI profile %s",
    async profile => {
      await expect(
        runChat(
          profile as IntelligenceProfile,
          [{ role: "user", content: "Hello" }]
        )
      ).rejects.toThrow("Unknown intelligence profile");
    }
  );

  it("avoids inference for aborted requests", async () => {
    const controller = new AbortController();
    controller.abort();

    const spy = vi.spyOn(globalThis, "fetch");

    try {
      await expect(
        runChat(
          "nova",
          [{ role: "user", content: "Hello" }],
          "", undefined, 120000, controller.signal
        )
      ).rejects.toThrow();

      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
