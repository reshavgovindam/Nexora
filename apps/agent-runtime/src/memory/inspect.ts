import { formatEther } from "viem";
import { getAgentMemory } from "./store.js";
import { identities } from "../agents/identities.js";

async function main() {
  console.log(`
========================================
 NEXORA / COGNITIVE MEMORY ARCHIVE
========================================
  `);

  for (const identity of identities) {
    const memories = await getAgentMemory(
      identity.id
    );

    console.log("--------------------------------");
    console.log(`AGENT: ${identity.name}`);
    console.log(`MEMORIES: ${memories.length}`);

    for (const memory of memories.slice(-5)) {
      console.log("");
      console.log(`TIME: ${memory.timestamp}`);
      console.log(`BLOCK: ${memory.blockNumber}`);
      console.log(`TYPE: ${memory.type}`);
      console.log(`OUTCOME: ${memory.outcome}`);
      console.log(`MEMORY: ${memory.description}`);

      if (memory.serviceId) {
        console.log(`SERVICE: ${memory.serviceId}`);
      }

      if (memory.amountWei !== undefined) {
        console.log(
          `AMOUNT: ${formatEther(
            BigInt(memory.amountWei)
          )} ETH`
        );
      }
    }

    console.log("");
  }
}

main().catch((error) => {
  console.error("MEMORY FAILURE:", error);
  process.exitCode = 1;
});
