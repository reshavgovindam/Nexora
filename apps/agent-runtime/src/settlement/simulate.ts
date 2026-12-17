import { simulateSettlement } from "./transaction.js";

async function main() {
  const [taskId, artifactId] = process.argv.slice(2);

  if (!taskId || !artifactId) {
    throw new Error("Task and artifact IDs required");
  }

  console.log(`
========================================
 NEXORA / TRANSACTION ENGINE
 FINANCIAL EXECUTION V.0.2
 MODE: SIMULATION ONLY
========================================
`);

  const result = await simulateSettlement(
    taskId,
    artifactId
  );

  console.log("CHAIN:", result.chainId);
  console.log("VAULT:", result.vaultAddress);
  console.log("OPERATOR:", result.operator);
  console.log("SERVICE:", result.serviceId);
  console.log("SENDER:", result.senderId.toString());
  console.log("RECIPIENT:", result.recipientId.toString());
  console.log("AMOUNT:", result.amountETH, "ETH");
  console.log("ESTIMATED GAS:", result.estimatedGas.toString());
  console.log("PURPOSE:", result.purpose);

  console.log("\nCONTRACT SIMULATION: SUCCESSFUL");
  console.log("TRANSACTION: NOT BROADCAST");
  console.log("NO FUNDS TRANSFERRED");
}

main().catch(error => {
  console.error("SIMULATION REJECTED:", error);
  process.exitCode = 1;
});
