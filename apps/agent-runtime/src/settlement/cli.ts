import { formatEther } from "viem";
import { prepareSettlement } from "./prepare.js";

async function main() {
  const [taskId, artifactId] =
    process.argv.slice(2);

  if (!taskId || !artifactId) {
    throw new Error(
      "Usage: settlement:preview <taskId> <artifactId>"
    );
  }

  console.log(`
========================================
 NEXORA / SETTLEMENT PROTOCOL
 FINANCIAL EXECUTION V.0.1
 MODE: VALIDATION ONLY
========================================
`);

  const settlement = await prepareSettlement(
    taskId,
    artifactId
  );

  console.log("TASK:", settlement.taskId);
  console.log("ARTIFACT:", settlement.artifactId);
  console.log("SERVICE:", settlement.serviceId);
  console.log("SENDER:", settlement.senderId.toString());
  console.log("RECIPIENT:", settlement.recipientId.toString());

  console.log(
    "AMOUNT:",
    formatEther(settlement.amount),
    "ETH"
  );

  console.log(
    "BLOCK:",
    settlement.observedBlock.toString()
  );

  console.log("CONTENT HASH:", settlement.contentHash);

  console.log("\nSECURITY CHECKS");
  console.log("TASK IDENTITY: VERIFIED");
  console.log("ARTIFACT INTEGRITY: VERIFIED");
  console.log("DATASET VALIDATION: PASSED");
  console.log("CATALOG PRICING: VERIFIED");
  console.log("AGENT STATUS: ACTIVE");
  console.log("RECIPIENT PERMISSION: APPROVED");
  console.log("FINANCIAL POLICY: PASSED");
  console.log("TASK BUDGET: PASSED");

  console.log("\nSETTLEMENT PREPARED");
  console.log("TRANSACTION: NOT SUBMITTED");
  console.log("NO FUNDS TRANSFERRED");
}

main().catch(error => {
  console.error("SETTLEMENT REJECTED:", error);
  process.exitCode = 1;
});
