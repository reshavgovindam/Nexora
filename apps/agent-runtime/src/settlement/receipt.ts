import {
  parseEventLogs,
  type Hash
} from "viem";

import {
  publicClient,
  vault
} from "../blockchain/client.js";

import {
  paymentEvent,
  verifyChainIdentity
} from "./chain-guard.js";

import type {
  SettlementRecord
} from "./schema.js";

export async function verifySettlementReceipt(
  record: SettlementRecord,
  transactionHash: Hash
) {
  await verifyChainIdentity();

  if (
    record.vaultAddress.toLowerCase() !==
    vault.address.toLowerCase()
  ) {
    throw new Error("Vault address mismatch");
  }

  const receipt =
    await publicClient.getTransactionReceipt({
      hash: transactionHash
    });

  if (receipt.status !== "success") {
    throw new Error("Transaction reverted");
  }

  if (
    receipt.to?.toLowerCase() !==
    vault.address.toLowerCase()
  ) {
    throw new Error("Transaction destination mismatch");
  }

  if (
    receipt.from.toLowerCase() !==
    record.operator.toLowerCase()
  ) {
    throw new Error("Transaction operator mismatch");
  }

  const logs = parseEventLogs({
    abi: [paymentEvent],
    eventName: "PaymentSettled",
    logs: receipt.logs.filter(
      log =>
        log.address.toLowerCase() ===
        vault.address.toLowerCase()
    ),
    strict: true
  });

  if (logs.length !== 1) {
    throw new Error("Unexpected payment event count");
  }

  const event = logs[0].args;

  if (event.senderId !== BigInt(record.senderId)) {
    throw new Error("Sender mismatch");
  }

  if (event.recipientId !== BigInt(record.recipientId)) {
    throw new Error("Recipient mismatch");
  }

  if (
    event.operator.toLowerCase() !==
    record.operator.toLowerCase()
  ) {
    throw new Error("Operator mismatch");
  }

  if (event.amount !== BigInt(record.amountWei)) {
    throw new Error("Payment amount mismatch");
  }

  if (event.purpose !== record.purpose) {
    throw new Error("Payment purpose mismatch");
  }

  await verifyChainIdentity();

  return {
    transactionHash: receipt.transactionHash,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed,
    senderId: event.senderId,
    recipientId: event.recipientId,
    amount: event.amount,
    purpose: event.purpose,
    verified: true as const
  };
}
