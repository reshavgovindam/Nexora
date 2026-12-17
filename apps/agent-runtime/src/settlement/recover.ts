import type { Hash } from "viem";

import {
  publicClient,
  vault
} from "../blockchain/client.js";

import {
  paymentEvent,
  verifyChainIdentity
} from "./chain-guard.js";

import { getSettlement } from "./journal.js";
import { transitionSettlement } from "./transitions.js";
import { verifySettlementReceipt } from "./receipt.js";

export async function recoverSettlement(id: string) {
  await verifyChainIdentity();

  const record = await getSettlement(id);

  if (record.status === "reverted") {
    throw new Error("Settlement previously reverted");
  }

  const prefix =
    `nexora:${record.taskId}:`;

  const logs = await publicClient.getLogs({
    address: vault.address,
    event: paymentEvent,
    fromBlock: 5n,
    toBlock: "latest",
    strict: true
  });

  const matches = logs.filter(
    log => log.args.purpose.startsWith(prefix)
  );

  if (matches.length > 1) {
    throw new Error("Multiple payments detected");
  }

  if (matches.length === 0) {
    if (record.transactionHash) {
      const receipt =
        await publicClient.getTransactionReceipt({
          hash: record.transactionHash as Hash
        });

      if (
        receipt.status === "reverted" &&
        record.status === "submitted"
      ) {
        await verifyChainIdentity();

        await transitionSettlement(
          id,
          "reverted",
          record.transactionHash as Hash
        );

        throw new Error("Transaction reverted");
      }
    }

    return {
      status: "unresolved" as const,
      message: "No matching payment found. Do not retry automatically."
    };
  }

  const hash = matches[0].transactionHash;

  if (!hash) {
    throw new Error("Missing transaction hash");
  }

  if (
    record.transactionHash &&
    record.transactionHash.toLowerCase() !==
      hash.toLowerCase()
  ) {
    throw new Error("Recovery hash mismatch");
  }

  const verified = await verifySettlementReceipt(
    record, hash
  );

  if (record.status === "prepared") {
    await transitionSettlement(
      id, "submitted", hash
    );
  }

  const current = await getSettlement(id);

  if (current.status === "submitted") {
    await transitionSettlement(
      id, "confirmed", hash
    );
  }

  return {
    status: "confirmed" as const,
    ...verified
  };
}
