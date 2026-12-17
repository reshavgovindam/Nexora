import type {
  AgentObservation,
  AgentDecision,
  AgentRole,
  AgentService
} from "../agents/types.js";

import {
  discoverServices
} from "../services/catalog.js";

import {
  validatePurchase
} from "../policies/validate.js";

const preferences: Record<AgentRole, AgentRole[]> = {
  research: ["data", "compute"],
  compute: ["data"],
  data: ["research"],
  security: []
};

export async function decide(
  agent: AgentObservation,
  isAllowed: (
    service: AgentService
  ) => Promise<boolean>
): Promise<AgentDecision> {
  if (agent.status !== "active") {
    return {
      type: "idle",
      reason: "Guardian protocol is active"
    };
  }

  const preferredCategories =
    preferences[agent.identity.role];

  const candidates = discoverServices(
    agent.identity.id
  )
    .filter((service) =>
      preferredCategories.includes(service.category)
    )
    .sort((a, b) => {
      const priority =
        preferredCategories.indexOf(a.category) -
        preferredCategories.indexOf(b.category);

      if (priority !== 0) return priority;

      if (a.price === b.price) return 0;

      return a.price < b.price ? -1 : 1;
    });

  for (const service of candidates) {
    const allowed = await isAllowed(service);

    const policy = validatePurchase(
      agent,
      service,
      allowed
    );

    if (!policy.approved) continue;

    return {
      type: "purchase_service",
      serviceId: service.id,
      recipientId: service.providerId,
      amount: service.price,
      reason:
        `${service.name} supports the agent's ` +
        `${agent.identity.role} objectives`
    };
  }

  return {
    type: "idle",
    reason: "No eligible affordable services"
  };
}
