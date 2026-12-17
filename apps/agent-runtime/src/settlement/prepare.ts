import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";

import { getTask } from "../tasks/store.js";
import { getArtifact } from "../artifacts/store.js";
import { getService } from "../services/catalog.js";
import { observeAgent } from "../blockchain/observe.js";
import { isRecipientAllowed } from "../blockchain/permissions.js";
import { validateSettlement } from "./validate.js";
import { verifyDeliverable } from "../tasks/deliverable.js";


const planSchema = z.object({
  taskId: z.string().uuid(),
  agentId: z.string(),
  objective: z.string(),
  budgetWei: z.string(),
  mode: z.literal("dry-run"),
  totalCostWei: z.string(),
  steps: z.tuple([
    z.object({
      action: z.literal("purchase_service"),
      serviceId: z.string(),
      recipientId: z.string(),
      costWei: z.string()
    }),
    z.object({
      action: z.literal("analyze"),
      costWei: z.literal("0")
    }),
    z.object({
      action: z.literal("deliver"),
      costWei: z.literal("0")
    })
  ])
});

export async function prepareSettlement(
  taskId: string,
  artifactId: string
) {
  const task = await getTask(taskId);
  const artifact = await getArtifact(artifactId);

  const raw = await readFile(
    resolve("data", "plans", `${task.id}.json`),
    "utf8"
  );

  const plan = planSchema.parse(JSON.parse(raw));

  if (
    plan.taskId !== task.id ||
    plan.agentId !== task.agentId ||
    plan.objective !== task.objective ||
    plan.budgetWei !== task.budgetWei
  ) {
    throw new Error("Plan identity mismatch");
  }

  const purchase = plan.steps[0];
  const service = getService(purchase.serviceId);

  if (!service) {
    throw new Error("Unknown service");
  }

  if (
    purchase.recipientId !== service.providerId.toString() ||
    purchase.costWei !== service.price.toString() ||
    plan.totalCostWei !== service.price.toString()
  ) {
    throw new Error("Plan pricing mismatch");
  }

  await verifyDeliverable(task, artifact);

  const agent = await observeAgent(
    BigInt(task.agentId)
  );

  const allowed = await isRecipientAllowed(
    agent.identity.id,
    service.providerId,
    agent.blockNumber
  );

  return validateSettlement(
    task,
    artifact,
    agent,
    service,
    allowed
  );
}
