import { isServiceSuitable } from "../services/suitability.js";
import type { Plan } from "./schema.js";
import type { Task } from "../tasks/schema.js";

import type {
  AgentObservation,
  AgentService
} from "../agents/types.js";

import {
  validatePurchase
} from "../policies/validate.js";

export function validatePlan(
  plan: Plan,
  task: Task,
  agent: AgentObservation,
  eligibleServices: AgentService[]
) {
  if (task.status !== "pending") {
    throw new Error("Task is not pending");
  }

  if (task.agentId !== agent.identity.id.toString()) {
    throw new Error("Task identity mismatch");
  }

  if (agent.status !== "active") {
    throw new Error("Agent is paused");
  }

  let totalCost = 0n;

  const purchased = new Set<string>();

  const deliveries = plan.steps.filter(
    step => step.action === "deliver"
  );

  if (
    deliveries.length !== 1 ||
    plan.steps.at(-1)?.action !== "deliver"
  ) {
    throw new Error(
      "Plan must end with exactly one delivery"
    );
  }

  const steps = plan.steps.map(step => {
    if (step.action !== "purchase_service") {
      return {
        ...step,
        costWei: "0"
      };
    }

    if (purchased.has(step.serviceId)) {
      throw new Error("Duplicate service purchase");
    }

    const service = eligibleServices.find(
      item => item.id === step.serviceId
    );

    if (!service) {
      throw new Error("Ineligible service");
    }

    if (!isServiceSuitable(service.id, task.objective)) {
      throw new Error("Selected service does not match mission scope");
    }

    const policy = validatePurchase(
      agent,
      service,
      true
    );

    if (!policy.approved) {
      throw new Error(policy.reason);
    }

    purchased.add(service.id);

    totalCost += service.price;

    return {
      ...step,
      recipientId: service.providerId.toString(),
      costWei: service.price.toString()
    };
  });

  const taskRemaining =
    BigInt(task.budgetWei) - BigInt(task.spentWei);

  if (totalCost > taskRemaining) {
    throw new Error("Plan exceeds task budget");
  }

  if (totalCost > agent.finances.balance) {
    throw new Error("Plan exceeds available capital");
  }

  if (totalCost > agent.finances.remainingBudget) {
    throw new Error("Plan exceeds agent budget");
  }

  return {
    ...plan,
    steps,
    totalCostWei: totalCost.toString()
  };
}
