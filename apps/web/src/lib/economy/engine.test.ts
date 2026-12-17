
import { describe, it, expect } from "vitest";

import {
  createInitialEconomy,
  validatePayment,
  executePayment,
  pauseAgent,
  resumeAgent,
  getEconomyMetrics,
} from "./engine";

import type { PaymentRequest } from "./types";

const ATLAS = "agent-001";
const NOVA = "agent-002";
const ECHO = "agent-003";

function payment(
  overrides: Partial<PaymentRequest> = {}
): PaymentRequest {
  return {
    senderId: ATLAS,
    recipientId: NOVA,
    amount: 1000,
    purpose: "Agent service payment",
    ...overrides,
  };
}

// ==========================================
// 01. GENESIS ECONOMY
// ==========================================

describe("Genesis Economy", () => {
  it("creates three agents", () => {
    const state = createInitialEconomy();

    expect(state.agents).toHaveLength(3);
  });

  it("initializes total capital to $225", () => {
    const state = createInitialEconomy();

    expect(
      getEconomyMetrics(state).totalCapital
    ).toBe(22500);
  });

  it("starts with no transactions", () => {
    const state = createInitialEconomy();

    expect(state.transactions).toHaveLength(0);
  });

  it("starts with all agents active", () => {
    const state = createInitialEconomy();

    expect(
      getEconomyMetrics(state).activeAgents
    ).toBe(3);
  });
});

// ==========================================
// 02. PAYMENT EXECUTION
// ==========================================

describe("Payment Execution", () => {
  it("approves a valid payment", () => {
    const state = createInitialEconomy();

    const next = executePayment(state, payment());

    expect(next.transactions[0].status)
      .toBe("approved");
  });

  it("deducts money from the sender", () => {
    const state = createInitialEconomy();

    const next = executePayment(state, payment());

    expect(next.agents[0].balance).toBe(9000);
  });

  it("credits money to the recipient", () => {
    const state = createInitialEconomy();

    const next = executePayment(state, payment());

    expect(next.agents[1].balance).toBe(8500);
  });

  it("updates the sender's total spending", () => {
    const state = createInitialEconomy();

    const next = executePayment(state, payment());

    expect(next.agents[0].totalSpent).toBe(1000);
  });

  it("does not mutate the original state", () => {
    const state = createInitialEconomy();
    const snapshot = structuredClone(state);

    executePayment(state, payment());

    expect(state).toEqual(snapshot);
  });

  it("conserves total network capital", () => {
    const state = createInitialEconomy();

    const next = executePayment(state, payment());

    expect(
      getEconomyMetrics(next).totalCapital
    ).toBe(
      getEconomyMetrics(state).totalCapital
    );
  });
});

// ==========================================
// 03. PAYMENT VALIDATION
// ==========================================

describe("Payment Validation", () => {
  it("rejects a nonexistent sender", () => {
    const state = createInitialEconomy();

    expect(
      validatePayment(
        state,
        payment({ senderId: "unknown" })
      )
    ).toBe("Sender does not exist");
  });

  it("rejects a nonexistent recipient", () => {
    const state = createInitialEconomy();

    expect(
      validatePayment(
        state,
        payment({ recipientId: "unknown" })
      )
    ).toBe("Recipient does not exist");
  });

  it("rejects self-transfers", () => {
    const state = createInitialEconomy();

    expect(
      validatePayment(
        state,
        payment({ recipientId: ATLAS })
      )
    ).toBe("Self-transfers are not allowed");
  });

  it.each([
    0,
    -100,
    10.5,
    NaN,
    Infinity,
    -Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ])("rejects invalid amount %s", (amount) => {
    const state = createInitialEconomy();

    expect(
      validatePayment(state, payment({ amount }))
    ).toBe("Invalid payment amount");
  });

  it("rejects insufficient balance", () => {
    const state = createInitialEconomy();

    expect(
      validatePayment(
        state,
        payment({ amount: 11000 })
      )
    ).toBe("Insufficient balance");
  });

  it("rejects spending above the limit", () => {
    const state = createInitialEconomy();

    expect(
      validatePayment(
        state,
        payment({ amount: 3001 })
      )
    ).toBe("Spending limit exceeded");
  });

  it("allows spending exactly at the limit", () => {
    const state = createInitialEconomy();

    expect(
      validatePayment(
        state,
        payment({ amount: 3000 })
      )
    ).toBeNull();
  });

  it("enforces cumulative spending limits", () => {
    let state = createInitialEconomy();

    state = executePayment(
      state,
      payment({ amount: 2000 })
    );

    expect(
      validatePayment(
        state,
        payment({ amount: 1001 })
      )
    ).toBe("Spending limit exceeded");
  });

  it("rejects unauthorized recipients", () => {
    const state = createInitialEconomy();

    state.agents[0].policy.allowedRecipients = [
      ECHO,
    ];

    expect(
      validatePayment(state, payment())
    ).toBe("Recipient is not authorized");
  });

  it("rejects recipient balance overflow", () => {
    const state = createInitialEconomy();

    state.agents[1].balance =
      Number.MAX_SAFE_INTEGER;

    expect(
      validatePayment(
        state,
        payment({ amount: 1 })
      )
    ).toBe("Recipient balance overflow");
  });
});

// ==========================================
// 04. EMERGENCY SECURITY
// ==========================================

describe("Emergency Security", () => {
  it("pauses an active agent", () => {
    const state = createInitialEconomy();

    const next = pauseAgent(state, ATLAS);

    expect(next.agents[0].status).toBe("paused");
  });

  it("blocks payments from paused agents", () => {
    const state = pauseAgent(
      createInitialEconomy(),
      ATLAS
    );

    const next = executePayment(state, payment());

    expect(next.transactions[0].status)
      .toBe("rejected");

    expect(next.transactions[0].reason)
      .toBe("Sender wallet is paused");
  });

  it("preserves financial state after rejection", () => {
    const state = createInitialEconomy();

    const next = executePayment(
      state,
      payment({ amount: 5000 })
    );

    expect(next.agents).toEqual(state.agents);

    expect(next.transactions[0].status)
      .toBe("rejected");
  });

  it("resumes a paused agent", () => {
    let state = createInitialEconomy();

    state = pauseAgent(state, ATLAS);
    state = resumeAgent(state, ATLAS);

    expect(state.agents[0].status).toBe("active");
  });

  it("allows valid payments after resuming", () => {
    let state = createInitialEconomy();

    state = pauseAgent(state, ATLAS);
    state = resumeAgent(state, ATLAS);
    state = executePayment(state, payment());

    expect(state.transactions[0].status)
      .toBe("approved");
  });
});

// ==========================================
// 05. ECONOMIC ANALYTICS
// ==========================================

describe("Economic Analytics", () => {
  it("tracks approved and rejected transactions", () => {
    let state = createInitialEconomy();

    state = executePayment(state, payment());

    state = executePayment(
      state,
      payment({ amount: 5000 })
    );

    const metrics = getEconomyMetrics(state);

    expect(metrics.totalTransactions).toBe(2);
    expect(metrics.approvedTransactions).toBe(1);
    expect(metrics.rejectedTransactions).toBe(1);
  });

  it("excludes rejected payments from volume", () => {
    let state = createInitialEconomy();

    state = executePayment(state, payment());

    state = executePayment(
      state,
      payment({ amount: 5000 })
    );

    expect(
      getEconomyMetrics(state).transactionVolume
    ).toBe(1000);
  });

  it("correctly counts paused and active agents", () => {
    const state = pauseAgent(
      createInitialEconomy(),
      ATLAS
    );

    const metrics = getEconomyMetrics(state);

    expect(metrics.activeAgents).toBe(2);
    expect(metrics.pausedAgents).toBe(1);
  });

  it("conserves capital across multiple payments", () => {
    let state = createInitialEconomy();

    state = executePayment(state, payment());

    state = executePayment(
      state,
      payment({
        senderId: NOVA,
        recipientId: ECHO,
        amount: 500,
      })
    );

    state = executePayment(
      state,
      payment({
        senderId: ECHO,
        recipientId: ATLAS,
        amount: 300,
      })
    );

    expect(
      getEconomyMetrics(state).totalCapital
    ).toBe(22500);
  });
});
