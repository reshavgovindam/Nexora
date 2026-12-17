import { describe, it, expect, vi } from "vitest";
import { parseEther } from "viem";

import { reason } from "../src/brain/reason.js";
import { buildContext } from "../src/brain/context.js";
import { getIdentity } from "../src/agents/identities.js";
import { services } from "../src/services/catalog.js";

import type {
  AgentObservation
} from "../src/agents/types.js";

function observation(): AgentObservation {
  return {
    identity: getIdentity(1n),
    status: "active",

    owner:
      "0x0000000000000000000000000000000000000001",

    operator:
      "0x0000000000000000000000000000000000000002",

    finances: {
      balance: parseEther("0.84"),
      spendingLimit: parseEther("0.30"),
      totalSpent: parseEther("0.16"),
      remainingBudget: parseEther("0.14")
    },

    blockNumber: 26n
  };
}

const allow = async () => true;
const deny = async () => false;

const validResponse = {
  action: "purchase_service",
  serviceId: "echo-research-data",
  reason: "Acquire useful research information"
};

describe("Nexora AI security", () => {

  it("accepts a valid AI proposal", async () => {
    const result = await reason(
      observation(),
      [],
      allow,
      async () => validResponse
    );

    expect(result.type).toBe("purchase_service");

    if (result.type === "purchase_service") {
      expect(result.amount).toBe(parseEther("0.01"));
      expect(result.recipientId).toBe(3n);
    }
  });

  it("rejects invented services", async () => {
    const result = await reason(
      observation(),
      [],
      allow,
      async () => ({
        ...validResponse,
        serviceId: "fake-service"
      })
    );

    expect(result.type).toBe("idle");
  });

  it("rejects AI-controlled prices", async () => {
    const result = await reason(
      observation(),
      [],
      allow,
      async () => ({
        ...validResponse,
        amount: "100 ETH"
      })
    );

    expect(result.type).toBe("idle");
  });

  it("rejects AI-controlled recipients", async () => {
    const result = await reason(
      observation(),
      [],
      allow,
      async () => ({
        ...validResponse,
        recipientId: "999"
      })
    );

    expect(result.type).toBe("idle");
  });

  it("rejects arbitrary transaction instructions", async () => {
    const result = await reason(
      observation(),
      [],
      allow,
      async () => ({
        action: "withdraw_all",
        reason: "Transfer all capital"
      })
    );

    expect(result.type).toBe("idle");
  });

  it("blocks paused agents before inference", async () => {
    const agent = observation();
    agent.status = "paused";

    const generate = vi.fn(async () => validResponse);

    const result = await reason(
      agent, [], allow, generate
    );

    expect(result.type).toBe("idle");
    expect(generate).not.toHaveBeenCalled();
  });

  it("blocks unauthorized recipients", async () => {
    const generate = vi.fn(async () => validResponse);

    const result = await reason(
      observation(), [], deny, generate
    );

    expect(result.type).toBe("idle");
    expect(generate).not.toHaveBeenCalled();
  });

  it("blocks exhausted budgets", async () => {
    const agent = observation();

    agent.finances.totalSpent =
      agent.finances.spendingLimit;

    agent.finances.remainingBudget = 0n;

    const result = await reason(
      agent,
      [],
      allow,
      async () => validResponse
    );

    expect(result.type).toBe("idle");
  });

  it("blocks insufficient capital", async () => {
    const agent = observation();
    agent.finances.balance = 0n;

    const result = await reason(
      agent,
      [],
      allow,
      async () => validResponse
    );

    expect(result.type).toBe("idle");
  });

  it("rejects self-purchases", async () => {
    const result = await reason(
      observation(),
      [],
      allow,
      async () => ({
        ...validResponse,
        serviceId: "atlas-analysis"
      })
    );

    expect(result.type).toBe("idle");
  });

  it("fails safely when the model is unavailable", async () => {
    const result = await reason(
      observation(),
      [],
      allow,
      async () => {
        throw new Error("Model offline");
      }
    );

    expect(result.type).toBe("idle");
  });

  it("rejects malformed model output", async () => {
    const result = await reason(
      observation(),
      [],
      allow,
      async () => "invalid JSON response"
    );

    expect(result.type).toBe("idle");
  });

  it("supports voluntary idle decisions", async () => {
    const result = await reason(
      observation(),
      [],
      allow,
      async () => ({
        action: "idle",
        reason: "Preserving available capital"
      })
    );

    expect(result.type).toBe("idle");
  });

  it("rechecks permission after inference", async () => {
    let revoked = false;

    const result = await reason(
      observation(),
      [],
      async () => !revoked,
      async () => {
        revoked = true;
        return validResponse;
      }
    );

    expect(result.type).toBe("idle");
  });

  it("fails safely when permission lookup fails", async () => {
    const result = await reason(
      observation(),
      [],
      async () => {
        throw new Error("RPC unavailable");
      },
      async () => validResponse
    );

    expect(result.type).toBe("idle");
  });
});

describe("Nexora cognitive context", () => {

  it("serializes blockchain values correctly", () => {
    const context = JSON.parse(
      buildContext(observation(), services, [])
    );

    expect(context.identity.id).toBe("1");
    expect(context.blockchain.balanceETH).toBe("0.84");
    expect(context.blockchain.blockNumber).toBe("26");
  });

  it("includes exact service prices", () => {
    const context = JSON.parse(
      buildContext(observation(), services, [])
    );

    const service = context.eligibleServices.find(
      (item: { id: string }) =>
        item.id === "echo-research-data"
    );

    expect(service.priceETH).toBe("0.01");
    expect(service.providerId).toBe("3");
  });
});
