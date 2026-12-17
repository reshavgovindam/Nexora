import { runInference } from "../../compute/inference.js";
import { getTask } from "../../tasks/store.js";
import { createArtifact } from "../../artifacts/store.js";

export async function deliverInference(
  taskId: string,
  consumerId: bigint,
  prompt: string
) {
  const task = await getTask(taskId);

  if (
    task.id !== taskId ||
    task.agentId !== consumerId.toString()
  ) {
    throw new Error("Consumer identity mismatch");
  }

  if (consumerId === 2n) {
    throw new Error("Nova cannot purchase its own service");
  }

  if (task.status !== "pending") {
    throw new Error("Task is not pending");
  }

  const price = 15000000000000000n;

  const remaining =
    BigInt(task.budgetWei) - BigInt(task.spentWei);

  if (remaining < price) {
    throw new Error("Insufficient task budget");
  }

  const result = await runInference(prompt);

  const content = JSON.stringify({
    service: "nova-inference",
    provider: "Nova",
    model: result.model,
    prompt,
    output: result.output,
    metrics: result.metrics,
    generatedAt: new Date().toISOString()
  }, null, 2);

  return createArtifact({
    taskId,
    serviceId: "nova-inference",
    providerId: "2",
    consumerId: consumerId.toString(),
    type: "inference",
    title: "Nova AI Inference Result",
    content
  });
}
