import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";

import { getTask } from "../tasks/store.js";
import { getArtifact } from "../artifacts/store.js";
import { generateReport } from "./report.js";
import { analyzeDataset } from "./engine.js";
import { hashContent } from "../artifacts/hash.js";

async function main() {
  const taskId = z.string().uuid().parse(process.argv[2]);
  const artifactId = z.string().uuid().parse(process.argv[3]);

  const task = await getTask(taskId);
  const artifact = await getArtifact(artifactId);

  if (!task || !artifact) {
    throw new Error("Task or artifact not found");
  }

  if (artifact.taskId !== taskId) {
    throw new Error("Artifact belongs to another task");
  }

  if (task.agentId !== "1") {
    throw new Error("This analytical workflow requires Atlas");
  }

  if (
    artifact.serviceId !== "echo-research-data" ||
    artifact.providerId !== "3"
  ) {
    throw new Error("Unsupported artifact provider or service");
  }

  const dataset = JSON.parse(artifact.content);
  const analysis = analyzeDataset(dataset);
  const report = generateReport(task.objective, dataset);

  const directory = resolve("data", "deliverables");

  await mkdir(directory, { recursive: true });

  const path = resolve(directory, `${taskId}.md`);

  await writeFile(path, report, {
    encoding: "utf8",
    flag: "wx"
  });

  console.log(`
========================================
 NEXORA / ANALYTICAL INTELLIGENCE
 RESEARCH ENGINE V.0.1
 MODE: UNPAID DEMONSTRATION
========================================
`);

  console.log("AGENT: Atlas");
  console.log("TASK:", taskId);
  console.log("ARTIFACT:", artifactId);
  console.log("RECORDS:", analysis.totalRecords);
  console.log("REGIONS:", analysis.totalRegions);
  console.log("SYNTHETIC:", analysis.synthetic);

  console.table(analysis.statistics);

  console.log("REPORT:", path);
  console.log("SHA-256:", hashContent(report));
  console.log("ANALYSIS: SUCCESSFUL");
  console.log("DELIVERABLE: GENERATED");
  console.log("SETTLEMENT: NOT EXECUTED");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
