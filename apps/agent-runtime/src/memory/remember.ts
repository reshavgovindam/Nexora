import { randomUUID } from "node:crypto";

import type {
  AgentObservation,
  AgentDecision
} from "../agents/types.js";

import { saveMemory } from "./store.js";

export async function rememberDecision(
  observation: AgentObservation,
  decision: AgentDecision
) {
  await saveMemory({
    id: randomUUID(),

    agentId:
      observation.identity.id.toString(),

    agentName:
      observation.identity.name,

    blockNumber:
      observation.blockNumber.toString(),

    timestamp:
      new Date().toISOString(),

    type: "decision",

    outcome:
      decision.type === "idle"
        ? "idle"
        : "proposed",

    description: decision.reason,

    ...(decision.type === "purchase_service"
      ? {
          serviceId: decision.serviceId,

          recipientId:
            decision.recipientId.toString(),

          amountWei:
            decision.amount.toString()
        }
      : {})
  });
}
