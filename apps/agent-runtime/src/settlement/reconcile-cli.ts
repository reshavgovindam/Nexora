import { formatEther } from "viem";
import { reconcileSettlement } from "./reconcile.js";

async function main() {
  const id = process.argv[2];

  if (!id) {
    throw new Error("Settlement ID required");
  }

  const result = await reconcileSettlement(id);

  console.log("");
  console.log("========================================");
  console.log(" NEXORA / TASK RECONCILIATION");
  console.log("========================================");
  console.log("AGENT: ATLAS");
  console.log("TASK:", result.task.id);
  console.log("STATUS:", result.task.status.toUpperCase());
  console.log("PAYMENT: VERIFIED");
  console.log("ARTIFACT: VERIFIED");
  console.log("REPORT: VERIFIED");
  console.log("MEMORY: PERSISTED");
  console.log("BUDGET:", formatEther(BigInt(result.task.budgetWei)), "ETH");
  console.log("SPENT:", formatEther(BigInt(result.task.spentWei)), "ETH");
  console.log("REMAINING:", formatEther(result.remainingBudget), "ETH");
  console.log("TRANSACTION:", result.transactionHash);
  console.log("TASK LIFECYCLE: COMPLETE");
  console.log("NO NEW TRANSACTION BROADCAST");
  console.log("========================================");
}

main().catch(error => {
  console.error("RECONCILIATION FAILED:", error.message);
  process.exitCode = 1;
});
