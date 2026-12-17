import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";

import { getTask } from "../tasks/store.js";
import { generateTaskPlan } from "../planning/planner.js";
import { deliverInference } from "../services/providers/nova.js";
import { deliverResearchDataset } from "../services/providers/echo.js";
import { missionInferencePrompt } from "../compute/report.js";
import { createDeliverable } from "../tasks/deliverable.js";
import { simulateSettlement } from "../settlement/transaction.js";

import { reconcileSettlement } from "../settlement/reconcile.js";
import { recoverSettlement } from "../settlement/recover.js";
import { acquireExecutionLock } from "../settlement/lock.js";
import { verifyChainIdentity } from "../settlement/chain-guard.js";

import {
  settlementId,
  savePreparedSettlement,
  listSettlements
} from "../settlement/journal.js";

import {
  requireMissionAuthorization,
  inspectMissionPlan
} from "./authorization.js";

export async function planMission(taskId: string) {
  const plan = await generateTaskPlan(taskId);

  const directory = resolve("data", "plans");

  await mkdir(directory, { recursive: true });

  await writeFile(
    resolve(directory, `${taskId}.json`),
    JSON.stringify(plan, null, 2),
    { encoding: "utf8", flag: "wx", flush: true }
  );

  const mission = await inspectMissionPlan(taskId);

  return {
    plan,
    planHash: mission.planHash
  };
}

export async function prepareMission(taskId: string) {
  await verifyChainIdentity();

  const mission = await requireMissionAuthorization(taskId);

  if (mission.task.status !== "pending") {
    throw new Error("Mission is not pending");
  }

  const lockId = createHash("sha256")
    .update(`mission:${taskId}`)
    .digest("hex");

  await acquireExecutionLock(
    lockId,
    resolve("data", "mission-locks")
  );

  const existing = await listSettlements();

  if (existing.some(item => item.taskId === taskId)) {
    throw new Error("Existing settlement requires recovery");
  }

  const current = await requireMissionAuthorization(taskId);

  if (current.planHash !== mission.planHash) {
    throw new Error("Mission plan changed");
  }

  const agentId = BigInt(current.task.agentId);

  const artifact = current.service.id === "nova-inference"
    ? await deliverInference(
        taskId,
        agentId,
        missionInferencePrompt(current.task.objective)
      )
    : current.service.id === "echo-research-data"
      ? await deliverResearchDataset(taskId, agentId)
      : (() => {
          throw new Error("Unsupported mission service");
        })();

  await createDeliverable(current.task, artifact);

  const simulation = await simulateSettlement(
    taskId,
    artifact.id
  );

  const approved = await requireMissionAuthorization(taskId);

  if (
    approved.planHash !== mission.planHash ||
    simulation.serviceId !== approved.authorization.serviceId ||
    simulation.senderId.toString() !== approved.authorization.agentId ||
    simulation.recipientId.toString() !== approved.authorization.recipientId ||
    simulation.amount.toString() !== approved.authorization.amountWei
  ) {
    throw new Error("Settlement authorization mismatch");
  }

  const id = settlementId(
    simulation.chainId,
    simulation.vaultAddress,
    taskId,
    simulation.serviceId
  );

  const now = new Date().toISOString();

  await savePreparedSettlement({
    id,
    taskId,
    artifactId: artifact.id,
    serviceId: simulation.serviceId,
    senderId: simulation.senderId.toString(),
    recipientId: simulation.recipientId.toString(),
    amountWei: simulation.amount.toString(),
    contentHash: simulation.contentHash,
    chainId: 31337,
    vaultAddress: simulation.vaultAddress,
    operator: simulation.operator,
    purpose: simulation.purpose,
    status: "prepared",
    createdAt: now,
    updatedAt: now
  });

  return {
    taskId,
    settlementId: id,
    artifactId: artifact.id,
    contentHash: simulation.contentHash,
    amountWei: simulation.amount.toString(),
    recipientId: simulation.recipientId.toString(),
    planHash: approved.planHash,
    status: "awaiting-payment-approval"
  };
}

export async function recoverMission(taskId: string) {
  await getTask(taskId);
  await verifyChainIdentity();

  const settlements = (await listSettlements())
    .filter(item => item.taskId === taskId);

  if (settlements.length !== 1) {
    throw new Error(
      "Mission requires manual investigation"
    );
  }

  const record = settlements[0];

  if (record.status !== "confirmed") {
    await recoverSettlement(record.id);
  }

  return reconcileSettlement(record.id);
}

export async function executeMission(taskId: string) {
  return prepareMission(taskId);
}
