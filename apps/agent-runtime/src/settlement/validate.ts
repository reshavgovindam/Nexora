import type { Task } from "../tasks/schema.js";
import type { Artifact } from "../artifacts/schema.js";
import type {
  AgentObservation,
  AgentService
} from "../agents/types.js";

import { validatePurchase } from "../policies/validate.js";
import { verifyContent } from "../artifacts/hash.js";

export function validateSettlement(
  task: Task,
  artifact: Artifact,
  agent: AgentObservation,
  service: AgentService,
  recipientAllowed: boolean
) {
  if (task.status !== "pending") {
    throw new Error("Task is not pending");
  }

  if (task.agentId !== agent.identity.id.toString()) {
    throw new Error("Task identity mismatch");
  }

  if (artifact.taskId !== task.id) {
    throw new Error("Artifact task mismatch");
  }

  if (artifact.consumerId !== task.agentId) {
    throw new Error("Artifact consumer mismatch");
  }

  if (artifact.providerId !== service.providerId.toString()) {
    throw new Error("Artifact provider mismatch");
  }

  if (artifact.serviceId !== service.id) {
    throw new Error("Artifact service mismatch");
  }

  if (
    !(
      (service.id === "echo-research-data" &&
       artifact.type === "dataset") ||
      (service.id === "nova-inference" &&
       artifact.type === "inference")
    )
  ) {
    throw new Error("Unsupported settlement service");
  }

  if (!verifyContent(
    artifact.content,
    artifact.contentHash
  )) {
    throw new Error("Artifact integrity failure");
  }

  const remaining =
    BigInt(task.budgetWei) - BigInt(task.spentWei);

  if (service.price > remaining) {
    throw new Error("Task budget exceeded");
  }

  const policy = validatePurchase(
    agent,
    service,
    recipientAllowed
  );

  if (!policy.approved) {
    throw new Error(policy.reason);
  }

  return {
    taskId: task.id,
    artifactId: artifact.id,
    contentHash: artifact.contentHash,
    serviceId: service.id,
    senderId: agent.identity.id,
    recipientId: service.providerId,
    amount: service.price,
    observedBlock: agent.blockNumber
  };
}
