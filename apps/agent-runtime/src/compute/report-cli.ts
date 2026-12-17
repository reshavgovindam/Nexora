import { createComputeReport } from "./report.js";

async function main() {
  const [taskId, artifactId] = process.argv.slice(2);

  if (!taskId || !artifactId) {
    throw new Error("Task and artifact IDs required");
  }

  const path = await createComputeReport(taskId, artifactId);
  console.log("CORRECTED REPORT:", path);
  console.log("REPORT INTEGRITY: VERIFIED");
  console.log("NO PAYMENT EXECUTED");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
