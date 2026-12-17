import { parseEther } from "viem";

import type {
  AgentObservation,
  AgentService
} from "../agents/types.js";

export const MAX_PURCHASE = parseEther("0.03");

export type PolicyResult =
  | { approved: true }
  | { approved: false; reason: string };

export function validatePurchase(
  agent: AgentObservation,
  service: AgentService,
  recipientAllowed: boolean
): PolicyResult {
  if (agent.status !== "active") {
    return {
      approved: false,
      reason: "Organism is paused"
    };
  }

  if (service.providerId === agent.identity.id) {
    return {
      approved: false,
      reason: "Self-purchase prohibited"
    };
  }

  if (service.price <= 0n) {
    return {
      approved: false,
      reason: "Invalid service price"
    };
  }

  if (service.price > agent.finances.balance) {
    return {
      approved: false,
      reason: "Insufficient capital"
    };
  }

  if (
    service.price >
    agent.finances.remainingBudget
  ) {
    return {
      approved: false,
      reason: "Spending budget exceeded"
    };
  }

  if (service.price > MAX_PURCHASE) {
    return {
      approved: false,
      reason: "Runtime purchase cap exceeded"
    };
  }

  if (!recipientAllowed) {
    return {
      approved: false,
      reason: "Recipient not authorized"
    };
  }

  return { approved: true };
}
