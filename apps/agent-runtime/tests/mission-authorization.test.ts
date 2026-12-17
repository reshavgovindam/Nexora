import { describe, it, expect } from "vitest";

import {
  hashPlan,
  authorizationSchema
} from "../src/missions/authorization.js";

const valid = {
  taskId: "75d8c1c5-caf3-44ad-acc2-271c477c6af6",
  agentId: "1",
  planHash: hashPlan("example plan"),
  serviceId: "nova-inference",
  recipientId: "2",
  amountWei: "15000000000000000",
  budgetWei: "30000000000000000",
  chainId: 31337,
  approvedAt: "2026-12-15T12:00:00.000Z"
};

describe("Mission authorization", () => {
  it("produces a deterministic SHA-256 hash", () => {
    expect(hashPlan("plan")).toBe(hashPlan("plan"));
    expect(hashPlan("plan")).toMatch(/^[a-f0-9]{64}$/);
  });

  it("detects modified plan content", () => {
    expect(hashPlan("plan A"))
      .not.toBe(hashPlan("plan B"));
  });

  it("detects changed plan prices", () => {
    expect(hashPlan('{"price":"100"}'))
      .not.toBe(hashPlan('{"price":"200"}'));
  });

  it("accepts a valid authorization", () => {
    expect(authorizationSchema.safeParse(valid).success)
      .toBe(true);
  });

  it("rejects another chain", () => {
    expect(authorizationSchema.safeParse({
      ...valid, chainId: 1
    }).success).toBe(false);
  });

  it("rejects invalid mission IDs", () => {
    expect(authorizationSchema.safeParse({
      ...valid, taskId: "../invalid"
    }).success).toBe(false);
  });

  it("rejects malformed plan hashes", () => {
    expect(authorizationSchema.safeParse({
      ...valid, planHash: "invalid"
    }).success).toBe(false);
  });

  it("rejects zero-value authorization", () => {
    expect(authorizationSchema.safeParse({
      ...valid, amountWei: "0"
    }).success).toBe(false);
  });

  it("rejects negative amounts", () => {
    expect(authorizationSchema.safeParse({
      ...valid, amountWei: "-100"
    }).success).toBe(false);
  });

  it("rejects unexpected authorization fields", () => {
    expect(authorizationSchema.safeParse({
      ...valid, unlimited: true
    }).success).toBe(false);
  });
});
