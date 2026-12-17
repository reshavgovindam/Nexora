import {
  verifyChainIdentity,
  assertNotSettled
} from "./chain-guard.js";

import { getSettlement } from "./journal.js";

async function main() {
  const id = process.argv[2];

  if (!id) {
    throw new Error("Settlement ID required");
  }

  const record = await getSettlement(id);

  if (record.status !== "prepared") {
    throw new Error("Settlement is not prepared");
  }

  const chain = await verifyChainIdentity();

  const replay = await assertNotSettled(
    record.taskId,
    record.serviceId
  );

  console.log("");
  console.log("========================================");
  console.log(" NEXORA / CHAIN GUARD");
  console.log(" FINANCIAL EXECUTION V.0.4");
  console.log("========================================");
  console.log("");
  console.log("CHAIN:", chain.chainId);
  console.log("GENESIS: VERIFIED");
  console.log("DEPLOYMENT: VERIFIED");
  console.log("VAULT: AVAILABLE");
  console.log("EVENTS SCANNED:", replay.checkedEvents);
  console.log("DUPLICATE PAYMENT: NONE");
  console.log("JOURNAL:", record.status.toUpperCase());
  console.log("CHAIN GUARD: PASSED");
  console.log("NO FUNDS TRANSFERRED");
}

main().catch(error => {
  console.error("GUARD REJECTED:", error.message);
  process.exitCode = 1;
});
