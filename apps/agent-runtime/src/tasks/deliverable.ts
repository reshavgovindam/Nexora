import {
  mkdir, readFile, writeFile
} from "node:fs/promises";
import { resolve } from "node:path";
import type { Task } from "./schema.js";
import type { Artifact } from "../artifacts/schema.js";
import { verifyContent } from "../artifacts/hash.js";
import { generateReport } from "../analysis/report.js";
import { buildComputeReport } from "../compute/report.js";

export function buildDeliverable(
  task: Task,
  artifact: Artifact
) {
  if (
    artifact.taskId !== task.id ||
    artifact.consumerId !== task.agentId ||
    artifact.providerId === task.agentId
  ) {
    throw new Error("Deliverable identity mismatch");
  }

  if (!verifyContent(
    artifact.content,
    artifact.contentHash
  )) {
    throw new Error("Deliverable artifact integrity failure");
  }

  if (
    artifact.serviceId === "echo-research-data" &&
    artifact.providerId === "3" &&
    artifact.type === "dataset"
  ) {
    return generateReport(
      task.objective,
      JSON.parse(artifact.content)
    );
  }

  if (
    artifact.serviceId === "nova-inference" &&
    artifact.providerId === "2" &&
    artifact.type === "inference"
  ) {
    return buildComputeReport(task, artifact);
  }

  throw new Error("Unsupported deliverable");
}

export async function verifyDeliverable(
  task: Task,
  artifact: Artifact
) {
  const expected = buildDeliverable(task, artifact);
  const path = resolve(
    "data", "deliverables", `${task.id}.md`
  );

  const actual = await readFile(path, "utf8");

  if (actual !== expected) {
    throw new Error("Deliverable integrity mismatch");
  }

  return path;
}

export async function createDeliverable(
  task: Task,
  artifact: Artifact
) {
  const report = buildDeliverable(task, artifact);
  const directory = resolve("data", "deliverables");
  await mkdir(directory, { recursive: true });

  const path = resolve(directory, `${task.id}.md`);

  try {
    await writeFile(path, report, {
      encoding: "utf8",
      flag: "wx",
      flush: true
    });
  } catch (error) {
    if (
      (error as NodeJS.ErrnoException).code !== "EEXIST"
    ) {
      throw error;
    }
  }

  return verifyDeliverable(task, artifact);
}
