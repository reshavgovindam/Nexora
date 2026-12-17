import {
  deliverResearchDataset
} from "./providers/echo.js";

import {
  getArtifact
} from "../artifacts/store.js";

async function main() {
  const taskId = process.argv[2];

  if (!taskId) {
    throw new Error("Usage: service:demo <taskId>");
  }

  console.log(`
========================================
 NEXORA / SERVICE PROTOCOL
 DIGITAL DELIVERY V.0.1
 MODE: UNPAID DEMONSTRATION
========================================
  `);

  const artifact = await deliverResearchDataset(
    taskId,
    1n
  );

  const verified = await getArtifact(
    artifact.id
  );

  const dataset = JSON.parse(verified.content);

  console.log("PROVIDER: Echo");
  console.log("CONSUMER: Atlas");
  console.log(`SERVICE: ${verified.serviceId}`);
  console.log(`ARTIFACT: ${verified.id}`);
  console.log(`TASK: ${verified.taskId}`);
  console.log(`TITLE: ${verified.title}`);
  console.log(`RECORDS: ${dataset.records.length}`);
  console.log(`SYNTHETIC: ${dataset.synthetic}`);
  console.log(`SHA-256: ${verified.contentHash}`);
  console.log("INTEGRITY: VERIFIED");
  console.log("DELIVERY: SUCCESSFUL");
  console.log("SETTLEMENT: NOT EXECUTED");

  console.table(dataset.records);
}

main().catch(error => {
  console.error("SERVICE FAILURE:", error);
  process.exitCode = 1;
});
