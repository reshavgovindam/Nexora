import { randomUUID } from "node:crypto";
import { parseEther } from "viem";

import {
  observeAgent
} from "../blockchain/observe.js";

import {
  taskSchema
} from "./schema.js";

import {
  saveTask
} from "./store.js";

export async function createTask(
  agentId: bigint,
  objective: string,
  budgetETH: string
) {
  if (!/^\d+(\.\d{1,18})?$/.test(budgetETH)) {
    throw new Error("Invalid task budget");
  }

  const budget = parseEther(budgetETH);

  if (budget <= 0n) {
    throw new Error(
      "Task budget must be positive"
    );
  }

  const agent = await observeAgent(agentId);

  if (agent.status !== "active") {
    throw new Error("Agent is paused");
  }

  if (budget > agent.finances.balance) {
    throw new Error("Insufficient capital");
  }

  if (budget > agent.finances.remainingBudget) {
    throw new Error(
      "Task exceeds remaining spending budget"
    );
  }

  const now = new Date().toISOString();

  const task = taskSchema.parse({
    id: randomUUID(),
    agentId: agentId.toString(),
    objective,
    budgetWei: budget.toString(),
    spentWei: "0",
    status: "pending",
    createdAt: now,
    updatedAt: now
  });

  await saveTask(task);

  return task;
}
