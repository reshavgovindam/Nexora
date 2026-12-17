import { formatEther } from "viem";

import { createTask } from "./create.js";
import { listTasks } from "./store.js";
import { getIdentity } from "../agents/identities.js";

import type { Task } from "./schema.js";

function displayTask(task: Task) {
  const agent = getIdentity(
    BigInt(task.agentId)
  );

  console.log("--------------------------------");
  console.log(`TASK: ${task.id}`);
  console.log(`AGENT: ${agent.name}`);
  console.log(`OBJECTIVE: ${task.objective}`);
  console.log(`STATUS: ${task.status}`);

  console.log(
    `BUDGET: ${formatEther(BigInt(task.budgetWei))} ETH`
  );

  console.log(
    `SPENT: ${formatEther(BigInt(task.spentWei))} ETH`
  );

  console.log(`CREATED: ${task.createdAt}`);
  console.log("");
}

async function main() {
  const [command, agentId, budget, ...words] =
    process.argv.slice(2);

  console.log(`
========================================
 NEXORA / OBJECTIVE PROTOCOL
 TASK MANAGEMENT V.0.1
========================================
  `);

  if (command === "create") {
    if (!agentId || !budget || !words.length) {
      throw new Error(
        'Usage: create <agentId> <budgetETH> "<objective>"'
      );
    }

    const task = await createTask(
      BigInt(agentId),
      words.join(" "),
      budget
    );

    displayTask(task);

    console.log("OBJECTIVE ASSIGNED");
    console.log("AWAITING AI PLANNING");
    console.log("NO FUNDS TRANSFERRED");

    return;
  }

  if (command === "list") {
    const tasks = await listTasks();

    console.log(`TOTAL TASKS: ${tasks.length}`);

    for (const task of tasks) {
      displayTask(task);
    }

    return;
  }

  throw new Error("Unknown task command");
}

main().catch(error => {
  console.error("TASK FAILURE:", error.message);
  process.exitCode = 1;
});
