import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";

import {
  createArtifact
} from "../../artifacts/store.js";

import {
  getTask
} from "../../tasks/store.js";

const datasetSchema = z.object({
  name: z.string(),
  version: z.string(),
  synthetic: z.literal(true),
  source: z.string(),
  description: z.string(),
  unit: z.literal("percent"),

  records: z.array(
    z.object({
      region: z.string(),
      year: z.number().int(),
      renewableShare: z.number().min(0).max(100)
    }).strict()
  ).min(1)
}).strict();

export async function deliverResearchDataset(
  taskId: string,
  consumerId: bigint
) {
  const task = await getTask(taskId);

  if (task.agentId !== consumerId.toString()) {
    throw new Error("Task consumer mismatch");
  }

  if (task.status !== "pending") {
    throw new Error("Task is not pending");
  }

  if (consumerId === 3n) {
    throw new Error("Self-service purchase prohibited");
  }

  const raw = await readFile(
    resolve(
      "data",
      "datasets",
      "renewable-energy-demo.json"
    ),
    "utf8"
  );

  const dataset = datasetSchema.parse(
    JSON.parse(raw)
  );

  return createArtifact({
    taskId,
    serviceId: "echo-research-data",
    providerId: "3",
    consumerId: consumerId.toString(),
    type: "dataset",
    title: dataset.name,
    content: JSON.stringify(dataset, null, 2)
  });
}
