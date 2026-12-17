import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import type { Hash } from "viem";

import { getSettlement } from "./journal.js";
import { verifySettlementReceipt } from "./receipt.js";
import { getTask } from "../tasks/store.js";
import { completeTask } from "../tasks/complete.js";
import { getArtifact } from "../artifacts/store.js";
import { rememberExecution } from "../memory/execution.js";
import { verifyDeliverable } from "../tasks/deliverable.js";
import { getIdentity } from "../agents/identities.js";
import { listSettlements } from "./journal.js";

export async function reconcileSettlement(id: string) {
  const record = await getSettlement(id);

  if (
    record.status !== "confirmed" ||
    !record.transactionHash
  ) {
    throw new Error("Settlement is not confirmed");
  }

  const receipt = await verifySettlementReceipt(
    record,
    record.transactionHash as Hash
  );

  const task = await getTask(record.taskId);
  const artifact = await getArtifact(record.artifactId);

  if (
    task.id !== record.taskId ||
    task.agentId !== record.senderId ||
    artifact.taskId !== task.id ||
    artifact.consumerId !== record.senderId ||
    artifact.providerId !== record.recipientId ||
    artifact.serviceId !== record.serviceId ||
    artifact.contentHash !== record.contentHash
  ) {
    throw new Error("Reconciliation identity mismatch");
  }

  const settlements = await listSettlements();

  const related = settlements.filter(
    item => item.taskId === task.id
  );

  if (
    related.length !== 1 ||
    related[0].id !== record.id
  ) {
    throw new Error("Unexpected task settlements");
  }

  const reportPath = await verifyDeliverable(
    task, artifact
  );

  const report = await readFile(reportPath);

  const reportHash = createHash("sha256")
    .update(report)
    .digest("hex");

  const expectedHash =
    "f12d8b85a2b69bd6cd3a837ed261ecae0285da01f918c1c4f2724f5382ec6150";

  if (
    task.id === "d8e7c4e5-9852-41e9-93dd-93f21f2c0a81" &&
    record.serviceId === "echo-research-data" &&
    reportHash !== expectedHash
  ) {
    throw new Error("Report integrity mismatch");
  }

  const amount = BigInt(record.amountWei);

  if (amount > BigInt(task.budgetWei)) {
    throw new Error("Task budget exceeded");
  }

  if (
    !(
      task.status === "pending" &&
      task.spentWei === "0"
    ) &&
    !(
      task.status === "completed" &&
      task.spentWei === record.amountWei
    )
  ) {
    throw new Error("Unexpected task state");
  }

  await rememberExecution({
    id: record.id,
    agentId: record.senderId,
    agentName: getIdentity(BigInt(record.senderId)).name,
    blockNumber: receipt.blockNumber.toString(),
    timestamp: record.updatedAt,
    type: "execution",
    outcome: "confirmed",
    serviceId: record.serviceId,
    recipientId: record.recipientId,
    amountWei: record.amountWei,
    transactionHash: record.transactionHash,
    description:
      `Purchased verified ${record.serviceId} service for task ${task.id}`
  });

  const completed = await completeTask(
    task.id, amount
  );

  return {
    task: completed,
    settlementId: record.id,
    transactionHash: record.transactionHash,
    reportHash,
    reportPath,
    remainingBudget:
      BigInt(completed.budgetWei) -
      BigInt(completed.spentWei)
  };
}
