import { describe, it, expect, vi, afterEach } from "vitest";
import { resolveModel } from "../src/intelligence/models.js";
import { runChat } from "../src/intelligence/chat.js";
import { respondToConversation } from "../src/conversation/respond.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Intelligence engine", () => {
  it("supports all four agents", () => {
    for (const agent of ["nexora", "atlas", "nova", "echo"] as const) {
      expect(resolveModel(agent)).toBe("qwen2.5:3b");
    }
  });

  it("rejects unapproved models", () => {
    vi.stubEnv("NEXORA_CHAT_MODEL", "qwen3:4b");
    expect(() => resolveModel("nexora")).toThrow();
  });

  it("rejects incomplete answers", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(
      new Response(JSON.stringify({
        model: "qwen2.5:3b",
        message: { role: "assistant", content: "Incomplete" },
        done: true,
        done_reason: "length"
      }))
    )));
    await expect(runChat("nexora", [
      { role: "user", content: "Hello" }
    ])).rejects.toThrow();
  });

  it("returns conversation without settlement", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(
      new Response(JSON.stringify({
        model: "qwen2.5:3b",
        message: { role: "assistant", content: "Hello!" },
        done: true,
        done_reason: "stop"
      }))
    )));
    const result = await respondToConversation({ message: "Hello" });
    expect(result.settlement).toBe(false);
    expect(result.message).toBe("Hello!");
  });
});

function reply(content: string) {
  return new Response(JSON.stringify({
    model: "qwen2.5:3b",
    message: { role: "assistant", content },
    done: true,
    done_reason: "stop"
  }));
}

describe("Semantic integration", () => {
  it("uses two-stage inference without settlement", async () => {
    const mock = vi.fn()
      .mockResolvedValueOnce(reply(JSON.stringify({
        intent: "advice",
        objective: "Suggest proposal ideas",
        strategy: "recommend",
        specialist: "atlas"
      })))
      .mockResolvedValueOnce(reply("Try a handwritten letter."));

    vi.stubGlobal("fetch", mock);

    const result = await respondToConversation({
      message: "Suggest a romantic proposal"
    });

    expect(mock).toHaveBeenCalledTimes(2);
    expect(result.settlement).toBe(false);
    expect(result.message).toBe("Try a handwritten letter.");

    const first = JSON.parse(mock.mock.calls[0][1].body);
    const second = JSON.parse(mock.mock.calls[1][1].body);

    expect(first.format.type).toBe("object");
    expect(second.messages[0].content)
      .toContain("Potential specialist: none");
  });

  it("falls back when semantic output is invalid", async () => {
    const mock = vi.fn()
      .mockResolvedValueOnce(reply("Invalid interpretation"))
      .mockResolvedValueOnce(reply("Hello!"));

    vi.stubGlobal("fetch", mock);

    const result = await respondToConversation({
      message: "Hey"
    });

    expect(mock).toHaveBeenCalledTimes(2);
    expect(result.message).toBe("Hello!");
    expect(result.settlement).toBe(false);
  });

  it("preserves context and closing guidance", async () => {
    const mock = vi.fn()
      .mockResolvedValueOnce(reply(JSON.stringify({
        intent: "closing",
        objective: "End the conversation",
        strategy: "acknowledge",
        specialist: "none"
      })))
      .mockResolvedValueOnce(reply("See you!"));

    vi.stubGlobal("fetch", mock);

    const result = await respondToConversation({
      message: "Nah I am good",
      history: [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Hey there!" }
      ]
    });

    const request = JSON.parse(mock.mock.calls[1][1].body);

    expect(request.messages[0].content)
      .toContain("Intent: closing");
    expect(request.messages[0].content)
      .toContain("without a follow-up question");
    expect(request.messages.slice(1)).toEqual([
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hey there!" },
      { role: "user", content: "Nah I am good" }
    ]);
    expect(result.settlement).toBe(false);
  });
});
