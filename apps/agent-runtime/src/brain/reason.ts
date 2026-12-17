import type {
  AgentObservation,
  AgentDecision,
  AgentService
} from "../agents/types.js";

import type {
  MemoryRecord
} from "../memory/types.js";

import {
  discoverServices
} from "../services/catalog.js";

import {
  validatePurchase
} from "../policies/validate.js";

import {
  generateDecision
} from "./providers/ollama.js";

import {
  decisionSchema
} from "./schemas/decision.js";

import {
  SYSTEM_PROMPT
} from "./prompts/system.js";

import { buildContext } from "./context.js";

export async function reason(
  agent: AgentObservation,
  memories: MemoryRecord[],
  isAllowed: (service: AgentService) => Promise<boolean>,
  generate = generateDecision
): Promise<AgentDecision> {

  if (agent.status !== "active") {
    return {
      type: "idle",
      reason: "Guardian protocol is active"
    };
  }

  try {
    const eligible: AgentService[] = [];

    for (const service of discoverServices(
      agent.identity.id
    )) {
      const policy = validatePurchase(
        agent,
        service,
        await isAllowed(service)
      );

      if (policy.approved) {
        eligible.push(service);
      }
    }

    if (eligible.length === 0) {
      return {
        type: "idle",
        reason: "No eligible services available"
      };
    }

    const raw = await generate(
      SYSTEM_PROMPT,
      buildContext(agent, eligible, memories)
    );

    const result = decisionSchema.parse(raw);

    if (result.action === "idle") {
      return {
        type: "idle",
        reason: result.reason
      };
    }

    const service = eligible.find(
      item => item.id === result.serviceId
    );

    if (!service) {
      return {
        type: "idle",
        reason: "AI selected an ineligible service"
      };
    }

    const policy = validatePurchase(
      agent,
      service,
      await isAllowed(service)
    );

    if (!policy.approved) {
      return {
        type: "idle",
        reason: policy.reason
      };
    }

    return {
      type: "purchase_service",
      serviceId: service.id,
      recipientId: service.providerId,
      amount: service.price,
      reason: result.reason
    };

  } catch (error) {
    console.error("AI inference rejected:", error);

    return {
      type: "idle",
      reason: "AI inference or validation failed"
    };
  }
}
