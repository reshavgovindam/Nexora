import { isServiceSuitable } from "../services/suitability.js";
import { formatEther } from "viem";

import { getTask } from "../tasks/store.js";

import {
  observeAgent
} from "../blockchain/observe.js";

import {
  isRecipientAllowed
} from "../blockchain/permissions.js";

import {
  discoverDeliverableServices
} from "../services/capabilities.js";

import {
  validatePurchase
} from "../policies/validate.js";

import {
  generateDecision
} from "../brain/providers/ollama.js";

import {
  getAgentMemory
} from "../memory/store.js";

import type {
  AgentService
} from "../agents/types.js";

import { listSettlements } from "../settlement/journal.js";
import { isSettlementImplemented } from "../services/capabilities.js";
import { planSchema } from "./schema.js";
import { validatePlan } from "./validate.js";
import { PLANNER_PROMPT } from "./prompt.js";

export async function generateTaskPlan(
  taskId: string
) {
  const task = await getTask(taskId);

  if (task.status !== "pending") {
    throw new Error("Task is not pending");
  }

  const agentId = BigInt(task.agentId);

  const observation = await observeAgent(agentId);

  if (observation.status !== "active") {
    throw new Error("Agent is paused");
  }

  const memories = await getAgentMemory(agentId);

  const taskRemaining =
    BigInt(task.budgetWei) - BigInt(task.spentWei);

  async function eligibleServices(
    agent: typeof observation
  ) {
    const eligible: AgentService[] = [];

    for (const service of discoverDeliverableServices(agentId)) {
      if (!isServiceSuitable(service.id, task.objective)) continue;

      if (service.price > taskRemaining) continue;

      if (!isSettlementImplemented(service.id)) continue;

      const existing = await listSettlements();

      if (existing.some(
        item => item.taskId === task.id
      )) continue;

      const allowed = await isRecipientAllowed(
        agentId,
        service.providerId,
        agent.blockNumber
      );

      const policy = validatePurchase(
        agent,
        service,
        allowed
      );

      if (policy.approved) {
        eligible.push(service);
      }
    }

    return eligible;
  }

  const eligible = await eligibleServices(observation);

  if (!eligible.length) {
    throw new Error("No eligible service matches mission scope");
  }

  const context = JSON.stringify({
    agent: {
      name: observation.identity.name,
      role: observation.identity.role,
      personality: observation.identity.personality
    },

    objective: task.objective,

    taskBudgetETH: formatEther(taskRemaining),

    availableCapitalETH: formatEther(
      observation.finances.balance
    ),

    agentBudgetETH: formatEther(
      observation.finances.remainingBudget
    ),

    recentMemories: memories.slice(-3),

    eligibleServices: eligible.map(service => ({
      id: service.id,
      name: service.name,
      description: service.description,
      priceETH: formatEther(service.price)
    }))
  });

  const raw = await generateDecision(
    PLANNER_PROMPT +
    "\
Use exactly three steps: purchase_service, analyze, deliver." +
    "\
Purchase exactly one eligible service." +
    "\
Echo provides synthetic renewable-energy demonstration data only." +
    "\
Do not claim that synthetic data represents real-world measurements.",
    context
  );

  const plan = planSchema.parse(raw);

  if (
    plan.steps.length !== 3 ||
    plan.steps[0].action !== "purchase_service" ||
    plan.steps[1].action !== "analyze" ||
    plan.steps[2].action !== "deliver"
  ) {
    throw new Error("Unsupported executable plan sequence");
  }

  // Refresh blockchain state after AI inference.
  const fresh = await observeAgent(agentId);

  const freshEligible = await eligibleServices(fresh);

  const originallyEligible = new Set(
    eligible.map(service => service.id)
  );

  const validated = validatePlan(
    plan,
    task,
    fresh,
    freshEligible.filter(
      service => originallyEligible.has(service.id)
    )
  );

  const purchase = validated.steps[0];

  if (!purchase || purchase.action !== "purchase_service") {
    throw new Error("Missing validated service");
  }

  const descriptions = purchase.serviceId === "nova-inference"
    ? {
        summary: "Use Nova's reasoning and analysis service to address the supplied objective.",
        steps: [
          "Acquire Nova's reasoning and analysis service.",
          "Analyze the supplied objective using the configured AI inference provider.",
          "Deliver a structured report addressing the objective and its limitations."
        ],
        completionCriteria: "Deliver a relevant AI-generated report without claiming external research or unsupported evidence."
      }
    : purchase.serviceId === "echo-research-data"
    ? {
        summary: "Analyze the synthetic renewable energy demonstration dataset.",
        steps: [
          "Acquire Echo's synthetic renewable energy dataset.",
          "Analyze and compare the demonstration data.",
          "Deliver a report with calculated results and dataset limitations."
        ],
        completionCriteria: "Deliver an analysis that clearly identifies the dataset as synthetic."
      }
    : null;

  if (!descriptions) {
    throw new Error("Unsupported executable service");
  }

  return {
    taskId: task.id,
    agentId: task.agentId,
    agentName: fresh.identity.name,
    objective: task.objective,
    budgetWei: task.budgetWei,
    observedBlock: fresh.blockNumber.toString(),
    createdAt: new Date().toISOString(),
    mode: "dry-run" as const,
    ...validated,
    summary: descriptions.summary,
    completionCriteria: descriptions.completionCriteria,
    steps: validated.steps.map((step, index) => ({
      ...step,
      description: descriptions.steps[index]!
    }))
  };
}
