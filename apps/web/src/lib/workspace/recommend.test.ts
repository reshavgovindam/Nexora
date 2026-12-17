import { describe, expect, it } from "vitest";
import { recommendTask } from "./recommend";

describe("Workspace recommendations", () => {
  it("requires a meaningful objective", () => {
    expect(recommendTask("hello")).toBeNull();
  });

  it("recommends Echo for synthetic energy analysis", () => {
    expect(recommendTask(
      "Analyze a synthetic renewable energy dataset"
    )?.provider).toBe("Echo");
  });

  it("uses the supported synthetic dataset price", () => {
    expect(recommendTask(
      "Compare synthetic renewable energy trends"
    )?.cost).toBe("0.01");
  });

  it("does not offer real dataset analysis", () => {
    expect(recommendTask(
      "Analyze a real renewable energy dataset"
    )).toBeNull();
  });

  it("does not advertise file processing", () => {
    expect(recommendTask(
      "Analyze my uploaded PDF document"
    )).toBeNull();
  });

  it("does not advertise live data access", () => {
    expect(recommendTask(
      "Find the latest market statistics"
    )).toBeNull();
  });

  it("suggests Nova for general reasoning", () => {
    expect(recommendTask(
      "Evaluate decentralized AI architecture"
    )?.provider).toBe("Nova");
  });

  it("uses the supported inference price", () => {
    expect(recommendTask(
      "Evaluate decentralized AI architecture"
    )?.cost).toBe("0.015");
  });
});
