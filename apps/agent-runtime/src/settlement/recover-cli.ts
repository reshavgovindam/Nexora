import { recoverSettlement } from "./recover.js";

async function main() {
  const id = process.argv[2];

  if (!id) {
    throw new Error("Settlement ID required");
  }

  console.log("");
  console.log("========================================");
  console.log(" NEXORA / SETTLEMENT RECOVERY");
  console.log("========================================");

  const result = await recoverSettlement(id);

  console.log("STATUS:", result.status.toUpperCase());

  if (result.status === "confirmed") {
    console.log("TRANSACTION:", result.transactionHash);
    console.log("BLOCK:", result.blockNumber.toString());
    console.log("RECEIPT: VERIFIED");
  } else {
    console.log(result.message);
  }

  console.log("NO NEW TRANSACTION BROADCAST");
}

main().catch(error => {
  console.error("RECOVERY REJECTED:", error.message);
  process.exitCode = 1;
});
