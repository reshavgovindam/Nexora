import { formatEther } from "viem";

import { identities } from "./agents/identities.js";
import { observeAgent } from "./blockchain/observe.js";

async function main() {
  console.log(`
========================================
 NEXORA / COGNITIVE RUNTIME
 GENESIS INTELLIGENCE SYSTEM
========================================
  `);

  for (const identity of identities) {
    const observation =
      await observeAgent(identity.id);

    console.log("--------------------------------");
    console.log(`AGENT: ${identity.name.toUpperCase()}`);
    console.log(`ROLE: ${identity.role}`);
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
      `PERSONALITY: ${identity.personality}`
    );

    console.log("OBJECTIVES:");

    for (const objective of identity.objectives) {
      console.log(`  - ${objective}`);
    }

    console.log("COGNITIVE STATE: OBSERVING");
    console.log("");
  }

  console.log("ALL AGENTS OBSERVED SUCCESSFULLY");
}

main().catch((error) => {
  console.error("RUNTIME FAILURE:", error);
  process.exitCode = 1;
});
