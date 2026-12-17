import { describe, it, expect } from "vitest";

import {
  paymentApprovalSchema,
  paymentConfirmationSchema
} from "../src/missions/payment-authorization.js";

const valid = {
  settlementId: "a".repeat(64),
  planHash: "b".repeat(64),
  contentHash: "c".repeat(64),
  amountWei: "15000000000000000",
  recipientId: "2",
  confirm: true
};

describe("Payment confirmation", () => {
  it("accepts exact payment confirmation", () => {
    expect(
      paymentConfirmationSchema.safeParse(valid).success
    ).toBe(true);
  });

  it("rejects missing confirmation", () => {
    const { confirm, ...input } = valid;

    expect(
      paymentConfirmationSchema.safeParse(input).success
    ).toBe(false);
  });

  it("rejects false confirmation", () => {
    expect(paymentConfirmationSchema.safeParse({
      ...valid,
      confirm: false
    }).success).toBe(false);
  });

  it("rejects invalid settlement IDs", () => {
    expect(paymentConfirmationSchema.safeParse({
      ...valid,
      settlementId: "invalid"
    }).success).toBe(false);
  });

  it("rejects invalid plan hashes", () => {
    expect(paymentConfirmationSchema.safeParse({
      ...valid,
      planHash: "invalid"
    }).success).toBe(false);
  });

  it("rejects invalid artifact hashes", () => {
    expect(paymentConfirmationSchema.safeParse({
      ...valid,
      contentHash: "invalid"
    }).success).toBe(false);
  });

  it("rejects zero payments", () => {
    expect(paymentConfirmationSchema.safeParse({
      ...valid,
      amountWei: "0"
    }).success).toBe(false);
  });

  it("rejects negative payments", () => {
    expect(paymentConfirmationSchema.safeParse({
      ...valid,
      amountWei: "-100"
    }).success).toBe(false);
  });

  it("rejects unexpected fields", () => {
    expect(paymentConfirmationSchema.safeParse({
      ...valid,
      operator: "unapproved"
    }).success).toBe(false);
  });

  it("validates persisted payment approvals", () => {
    const { confirm, ...input } = valid;

    expect(paymentApprovalSchema.safeParse({
      ...input,
      taskId: "75d8c1c5-caf3-44ad-acc2-271c477c6af6",
      artifactId: "ca92e9f7-b73e-423d-bac6-aedbd17afbdd",
      approvedAt: new Date().toISOString()
    }).success).toBe(true);
  });
});
