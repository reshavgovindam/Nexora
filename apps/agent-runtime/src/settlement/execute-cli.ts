import { formatEther } from "viem";
import { executeSettlement } from "./execute.js";
import { getSettlement } from "./journal.js";

async function main() {
  const id = process.argv[2];

  if (!id) {
    throw new Error("Settlement ID required");
  }

  if (process.env.NEXORA_EXECUTE !== "true") {
    throw new Error("Execution requires explicit authorization");
  }

  const record = await getSettlement(id);

  console.log("");
  console.log("========================================");
  console.log(" NEXORA / AUTONOMOUS SETTLEMENT");
  console.log("========================================");
  console.log("NETWORK: LOCAL ANVIL");
  console.log("SENDER:", record.senderId);
  console.log("RECIPIENT:", record.recipientId);
  console.log("SERVICE:", record.serviceId);
  console.log("AMOUNT:", formatEther(BigInt(record.amountWei)), "ETH");
  console.log("EXECUTING SETTLEMENT...");

  const result = await executeSettlement(id);

  console.log("");
  console.log("STATUS: CONFIRMED");
  console.log("TRANSACTION:", result.transactionHash);
  console.log("BLOCK:", result.blockNumber.toString());
  console.log("GAS USED:", result.gasUsed.toString());
  console.log("RECEIPT: VERIFIED");
  console.log("PAYMENT: SUCCESSFUL");
  console.log("========================================");
}

main().catch(error => {
  console.error("EXECUTION STOPPED:", error.message);
  console.error("Do not retry automatically.");
  process.exitCode = 1;
});
