import { describe, it, expect } from "vitest";
import { parseEther } from "viem";

import { decide } from "../src/brain/decide.js";

import {
  validatePurchase
} from "../src/policies/validate.js";

import {
  getIdentity
} from "../src/agents/identities.js";

import {
  services
} from "../src/services/catalog.js";

import type {
  AgentObservation
} from "../src/agents/types.js";

function observation(): AgentObservation {
  return {
    identity: getIdentity(1n),
    status: "active",
    owner: "0x0000000000000000000000000000000000000001",
    operator: "0x0000000000000000000000000000000000000002",
    finances: {
      balance: parseEther("0.84"),
      spendingLimit: parseEther("0.30"),
      totalSpent: parseEther("0.16"),
      remainingBudget: parseEther("0.14")
    },
    blockNumber: 26n
  };
}

const service = services.find(
  (item) => item.id === "echo-research-data"
)!;

describe("Nexora financial policies", () => {
  it("approves an affordable authorized service", () => {
    expect(
      validatePurchase(observation(), service, true)
        .approved
    ).toBe(true);
  });

  it("rejects paused organisms", () => {
    const agent = observation();
    agent.status = "paused";

    expect(
      validatePurchase(agent, service, true).approved
    ).toBe(false);
  });

  it("rejects unauthorized recipients", () => {
    expect(
      validatePurchase(observation(), service, false)
        .approved
    ).toBe(false);
  });

  it("rejects insufficient capital", () => {
    const agent = observation();
    agent.finances.balance = 0n;

    expect(
      validatePurchase(agent, service, true).approved
    ).toBe(false);
  });

  it("rejects exhausted spending budgets", () => {
    const agent = observation();
    agent.finances.remainingBudget = 0n;

    expect(
      validatePurchase(agent, service, true).approved
    ).toBe(false);
  });

  it("rejects self-purchases", () => {
    expect(
      validatePurchase(
        observation(),
        { ...service, providerId: 1n },
        true
      ).approved
    ).toBe(false);
  });

  it("rejects zero-priced purchases", () => {
    expect(
      validatePurchase(
        observation(),
        { ...service, price: 0n },
        true
      ).approved
    ).toBe(false);
  });

  it("enforces the runtime purchase cap", () => {
    expect(
      validatePurchase(
        observation(),
        { ...service, price: parseEther("0.04") },
        true
      ).approved
    ).toBe(false);
  });
});

describe("Nexora decision engine", () => {
  it("selects a relevant affordable service", async () => {
    const decision = await decide(
      observation(),
      async () => true
    );

    expect(decision.type).toBe("purchase_service");

    if (decision.type === "purchase_service") {
      expect(decision.serviceId)
        .toBe("echo-research-data");
    }
  });

  it("idles when paused", async () => {
    const agent = observation();
    agent.status = "paused";

    const decision = await decide(
      agent,
      async () => true
    );

    expect(decision.type).toBe("idle");
  });

  it("idles when all recipients are unauthorized", async () => {
    const decision = await decide(
      observation(),
      async () => false
    );

    expect(decision.type).toBe("idle");
  });

  it("idles when budget is exhausted", async () => {
    const agent = observation();
    agent.finances.remainingBudget = 0n;

    const decision = await decide(
      agent,
      async () => true
    );

    expect(decision.type).toBe("idle");
  });

  it("selects an alternative authorized provider", async () => {
    const decision = await decide(
      observation(),
      async (candidate) => candidate.providerId === 2n
    );

    expect(decision.type).toBe("purchase_service");

    if (decision.type === "purchase_service") {
      expect(decision.recipientId).toBe(2n);
    }
  });
});
