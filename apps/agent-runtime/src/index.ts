import { formatEther } from "viem";

import { identities } from "./agents/identities.js";

import {
  runCognitiveCycle
} from "./runtime/cycle.js";

async function main() {
  console.log(`
========================================
 NEXORA / COGNITIVE RUNTIME
 AUTONOMOUS DECISION SYSTEM V.0.3
 MODE: DRY RUN
========================================
  `);

  for (const identity of identities) {
    const result = await runCognitiveCycle(
      identity.id
    );

    const { observation, decision } = result;

    console.log("--------------------------------");
    console.log(`AGENT: ${identity.name}`);
    console.log(`STATUS: ${observation.status}`);
    console.log(`BLOCK: ${observation.blockNumber}`);

    console.log(
      `CAPITAL: ${formatEther(
        observation.finances.balance
      )} ETH`
    );

    console.log(
      `BUDGET: ${formatEther(
        observation.finances.remainingBudget
      )} ETH`
    );

    console.log(
      `PREVIOUS MEMORIES: ${result.previousMemories}`
    );

    console.log(`INTELLIGENCE: ${result.intelligence}`);
    console.log(`DECISION: ${decision.type}`);
    console.log(`REASON: ${decision.reason}`);

    if (decision.type === "purchase_service") {
      console.log(`SERVICE: ${decision.serviceId}`);
      console.log(`RECIPIENT: ${decision.recipientId}`);

      console.log(
        `COST: ${formatEther(decision.amount)} ETH`
      );

      console.log(
        "POLICY: APPROVED AT OBSERVED BLOCK"
      );

      console.log(
        "EXECUTION: SIMULATED / NOT SUBMITTED"
      );
    }

    console.log("");
  }

  console.log("COGNITIVE CYCLE COMPLETE");
  console.log("NO FUNDS TRANSFERRED");
}

main().catch((error) => {
  console.error("RUNTIME FAILURE:", error);
  process.exitCode = 1;
});
