import { isServiceSuitable } from "../services/suitability.js";
import { createHash } from "node:crypto";
import {
  mkdir,
  readFile,
  writeFile
} from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";

import { getTask } from "../tasks/store.js";
import { getService } from "../services/catalog.js";
import { observeAgent } from "../blockchain/observe.js";
import { isRecipientAllowed } from "../blockchain/permissions.js";
import { validatePurchase } from "../policies/validate.js";
import { isSettlementImplemented } from "../services/capabilities.js";
import { verifyChainIdentity } from "../settlement/chain-guard.js";
import { listSettlements } from "../settlement/journal.js";

const uuid = z.string().uuid();
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const amount = z.string().regex(/^[1-9]\d{0,77}$/);

const planSchema = z.object({
  taskId: uuid,
  agentId: z.string(),
  objective: z.string(),
  budgetWei: amount,
  mode: z.literal("dry-run"),
  summary: z.string().min(1).max(1000),
  completionCriteria: z.string().min(1).max(1000),
  totalCostWei: amount,
  steps: z.tuple([
    z.object({
      action: z.literal("purchase_service"),
      description: z.string().min(1).max(500),
      serviceId: z.string(),
      recipientId: z.string(),
      costWei: amount
    }),
    z.object({
      action: z.literal("analyze"),
      description: z.string().min(1).max(500),
      costWei: z.literal("0")
    }),
    z.object({
      action: z.literal("deliver"),
      description: z.string().min(1).max(500),
      costWei: z.literal("0")
    })
  ])
});

export const authorizationSchema = z.object({
  taskId: uuid,
  agentId: z.string(),
  planHash: hash,
  serviceId: z.string(),
  recipientId: z.string(),
  amountWei: amount,
  budgetWei: amount,
  chainId: z.literal(31337),
  approvedAt: z.string().datetime()
}).strict();

export function hashPlan(raw: string) {
  return createHash("sha256")
    .update(raw, "utf8")
    .digest("hex");
}

export async function inspectMissionPlan(taskId: string) {
  uuid.parse(taskId);

  const task = await getTask(taskId);

  const raw = await readFile(
    resolve("data", "plans", `${taskId}.json`),
    "utf8"
  );

  const plan = planSchema.parse(JSON.parse(raw));

  if (
    plan.taskId !== task.id ||
    plan.agentId !== task.agentId ||
    plan.objective !== task.objective ||
    plan.budgetWei !== task.budgetWei
  ) {
    throw new Error("Mission plan identity mismatch");
  }

  const purchase = plan.steps[0];
  const service = getService(purchase.serviceId);

  if (
    !service ||
    !isSettlementImplemented(purchase.serviceId)
  ) {
    throw new Error("Unsupported mission service");
  }

  if (
    purchase.recipientId !== service.providerId.toString() ||
    purchase.costWei !== service.price.toString() ||
    plan.totalCostWei !== service.price.toString()
  ) {
    throw new Error("Mission plan pricing mismatch");
  }

  if (
    service.price >
    BigInt(task.budgetWei) - BigInt(task.spentWei)
  ) {
    throw new Error("Mission budget exceeded");
  }

  if (!isServiceSuitable(service.id, task.objective)) {
    throw new Error("Selected service does not match mission scope");
  }

  return {
    task,
    plan,
    service,
    planHash: hashPlan(raw)
  };
}

export async function approveMission(
  taskId: string,
  expectedPlanHash: string
) {
  hash.parse(expectedPlanHash);

  await verifyChainIdentity();

  const mission = await inspectMissionPlan(taskId);

  if (mission.task.status !== "pending") {
    throw new Error("Mission is not pending");
  }

  if (mission.planHash !== expectedPlanHash) {
    throw new Error("Plan changed since review");
  }

  const settlements = await listSettlements();

  if (settlements.some(item => item.taskId === taskId)) {
    throw new Error("Mission already has a settlement");
  }

  const agent = await observeAgent(
    BigInt(mission.task.agentId)
  );

  const allowed = await isRecipientAllowed(
    agent.identity.id,
    mission.service.providerId,
    agent.blockNumber
  );

  const policy = validatePurchase(
    agent,
    mission.service,
    allowed
  );

  if (!policy.approved) {
    throw new Error(policy.reason);
  }

  const authorization = authorizationSchema.parse({
    taskId,
    agentId: mission.task.agentId,
    planHash: mission.planHash,
    serviceId: mission.service.id,
    recipientId: mission.service.providerId.toString(),
    amountWei: mission.service.price.toString(),
    budgetWei: mission.task.budgetWei,
    chainId: 31337,
    approvedAt: new Date().toISOString()
  });

  const directory = resolve("data", "authorizations");

  await mkdir(directory, {
    recursive: true,
    mode: 0o700
  });

  await writeFile(
    resolve(directory, `${taskId}.json`),
    JSON.stringify(authorization, null, 2),
    {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
      flush: true
    }
  );

  return authorization;
}

export async function requireMissionAuthorization(
  taskId: string
) {
  const mission = await inspectMissionPlan(taskId);

  const authorization = authorizationSchema.parse(
    JSON.parse(
      await readFile(
        resolve(
          "data",
          "authorizations",
          `${taskId}.json`
        ),
        "utf8"
      )
    )
  );

  if (
    authorization.taskId !== taskId ||
    authorization.agentId !== mission.task.agentId ||
    authorization.planHash !== mission.planHash ||
    authorization.serviceId !== mission.service.id ||
    authorization.recipientId !==
      mission.service.providerId.toString() ||
    authorization.amountWei !==
      mission.service.price.toString() ||
    authorization.budgetWei !== mission.task.budgetWei
  ) {
    throw new Error("Mission authorization mismatch");
  }

  return { ...mission, authorization };
}
