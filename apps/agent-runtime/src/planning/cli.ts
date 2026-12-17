import { formatEther } from "viem";

import {
  mkdir,
  writeFile
} from "node:fs/promises";

import { resolve } from "node:path";

import {
  generateTaskPlan
} from "./planner.js";

async function main() {
  const taskId = process.argv[2];

  if (!taskId) {
    throw new Error("Usage: plan <taskId>");
  }

  console.log(`
========================================
 NEXORA / COGNITIVE PLANNER
 OBJECTIVE INTELLIGENCE V.0.1
 MODE: DRY RUN
========================================
  `);

  console.log("GENERATING EXECUTION PLAN...");

  const plan = await generateTaskPlan(taskId);

  console.log(`AGENT: ${plan.agentName}`);
  console.log(`OBJECTIVE: ${plan.objective}`);
  console.log(`STRATEGY: ${plan.summary}`);
  console.log(`BLOCK: ${plan.observedBlock}`);

  console.log("\nEXECUTION SEQUENCE\n");

  for (const [index, step] of plan.steps.entries()) {
    console.log(`STEP ${index + 1}`);
    console.log(`ACTION: ${step.action}`);
    console.log(`DESCRIPTION: ${step.description}`);

    if (step.action === "purchase_service") {
      console.log(`SERVICE: ${step.serviceId}`);
    }

    console.log(
      `COST: ${formatEther(BigInt(step.costWei))} ETH`
    );

    console.log("");
  }

  console.log(
    `TOTAL COST: ${formatEther(BigInt(plan.totalCostWei))} ETH`
  );

  console.log(
    `TASK BUDGET: ${formatEther(BigInt(plan.budgetWei))} ETH`
  );

  console.log(
    `COMPLETION CRITERIA: ${plan.completionCriteria}`
  );

  const directory = resolve("data", "plans");

  await mkdir(directory, { recursive: true });

  const file = resolve(
    directory,
    `${plan.taskId}.json`
  );

  await writeFile(
    file,
    JSON.stringify(plan, null, 2),
    { encoding: "utf8", flag: "wx" }
  );

  console.log("\nPLAN VALIDATED");
  console.log(`PLAN SAVED: ${file}`);
  console.log("AWAITING EXECUTION");
  console.log("NO FUNDS TRANSFERRED");
}

main().catch(error => {
  console.error("PLANNING FAILURE:", error.message);
  process.exitCode = 1;
});
