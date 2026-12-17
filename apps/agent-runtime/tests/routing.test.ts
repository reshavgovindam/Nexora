import { describe, it, expect } from "vitest";
import { selectConversationProfile } from "../src/intelligence/routing.js";

describe("Specialist routing", () => {
  it.each([
    ["casual", "atlas", "nexora"],
    ["advice", "nova", "nexora"],
    ["closing", "echo", "nexora"],
    ["question", "atlas", "nexora"],
    ["analysis", "nova", "nova"],
    ["mission", "atlas", "atlas"],
    ["analysis", "echo", "nexora"],
    ["analysis", "unknown", "nexora"]
  ])("routes %s with %s to %s", (intent, specialist, expected) => {
    expect(selectConversationProfile({
      intent, specialist
    })).toBe(expected);
  });

  it("defaults safely without interpretation", () => {
    expect(selectConversationProfile(null)).toBe("nexora");
  });
});
