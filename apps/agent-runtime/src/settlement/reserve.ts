import { simulateSettlement } from "./transaction.js";

import {
  settlementId,
  savePreparedSettlement
} from "./journal.js";

async function main() {
  const [taskId, artifactId] = process.argv.slice(2);

  if (!taskId || !artifactId) {
    throw new Error("Task and artifact IDs required");
  }

  const result = await simulateSettlement(
    taskId,
    artifactId
  );

  const id = settlementId(
    result.chainId,
    result.vaultAddress,
    result.taskId,
    result.serviceId
  );

  const now = new Date().toISOString();

  const record = await savePreparedSettlement({
    id,
    taskId: result.taskId,
    artifactId: result.artifactId,
    serviceId: result.serviceId,
    senderId: result.senderId.toString(),
    recipientId: result.recipientId.toString(),
    amountWei: result.amount.toString(),
    contentHash: result.contentHash,
    chainId: 31337,
    vaultAddress: result.vaultAddress,
    operator: result.operator,
    purpose: result.purpose,
    status: "prepared",
    createdAt: now,
    updatedAt: now
  });

  console.log(`
========================================
 NEXORA / SETTLEMENT JOURNAL
 FINANCIAL EXECUTION V.0.3
 MODE: PREPARATION ONLY
========================================
`);

  console.log("SETTLEMENT ID:", record.id);
  console.log("TASK:", record.taskId);
  console.log("SERVICE:", record.serviceId);
  console.log("AMOUNT:", result.amountETH, "ETH");
  console.log("STATUS:", record.status.toUpperCase());
  console.log("JOURNAL: PERSISTED");
  console.log("TRANSACTION: NOT SUBMITTED");
  console.log("NO FUNDS TRANSFERRED");
}

main().catch(error => {
  console.error("PREPARATION REJECTED:", error.message);
  process.exitCode = 1;
});
