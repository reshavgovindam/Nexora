import { describe, it, expect } from "vitest";
import {
  isServiceSuitable
} from "../src/services/suitability.js";

describe("Service suitability", () => {
  it("accepts explicitly synthetic renewable energy data", () => {
    expect(isServiceSuitable(
      "echo-research-data",
      "Analyze a synthetic renewable energy dataset"
    )).toBe(true);
  });

  it("rejects unrelated objectives", () => {
    expect(isServiceSuitable(
      "echo-research-data",
      "Analyze decentralized payment architecture"
    )).toBe(false);
  });

  it("rejects requests for real renewable energy data", () => {
    expect(isServiceSuitable(
      "echo-research-data",
      "Collect real renewable energy data"
    )).toBe(false);
  });

  it("accepts Nova inference", () => {
    expect(isServiceSuitable(
      "nova-inference",
      "Explain decentralized AI infrastructure"
    )).toBe(true);
  });

  it("rejects unsupported services", () => {
    expect(isServiceSuitable(
      "unknown-service",
      "Analyze a synthetic renewable energy dataset"
    )).toBe(false);
  });
});
