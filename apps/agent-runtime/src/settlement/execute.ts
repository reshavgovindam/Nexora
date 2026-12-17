import { requirePaymentAuthorization } from "../missions/payment-authorization.js";
import {
  createWalletClient,
  http,
  parseAbi,
  type Address
} from "viem";

import { foundry } from "viem/chains";
import { publicClient, vault } from "../blockchain/client.js";
import { getSettlement } from "./journal.js";
import { requireMissionAuthorization } from "../missions/authorization.js";
import { simulateSettlement } from "./transaction.js";
import { acquireExecutionLock } from "./lock.js";
import { transitionSettlement } from "./transitions.js";
import { verifySettlementReceipt } from "./receipt.js";

import {
  verifyChainIdentity,
  assertNotSettled
} from "./chain-guard.js";

const paymentAbi = parseAbi([
  "function executePayment(uint256 senderId, uint256 recipientId, uint256 amount, string purpose)"
]);

export async function executeSettlement(id: string) {
  if (process.env.NEXORA_ENABLE_PAYMENTS !== "true") {
    throw new Error("Payment execution is disabled");
  }

  const record = await getSettlement(id);

  if (record.status !== "prepared") {
    throw new Error("Settlement is not prepared");
  }

  await verifyChainIdentity();

  const simulation = await simulateSettlement(
    record.taskId,
    record.artifactId
  );

  if (
    simulation.taskId !== record.taskId ||
    simulation.artifactId !== record.artifactId ||
    simulation.serviceId !== record.serviceId ||
    simulation.contentHash !== record.contentHash ||
    simulation.senderId.toString() !== record.senderId ||
    simulation.recipientId.toString() !== record.recipientId ||
    simulation.amount.toString() !== record.amountWei ||
    simulation.chainId !== record.chainId ||
    simulation.operator.toLowerCase() !==
      record.operator.toLowerCase() ||
    simulation.vaultAddress.toLowerCase() !==
      record.vaultAddress.toLowerCase() ||
    simulation.purpose !== record.purpose
  ) {
    throw new Error("Settlement simulation mismatch");
  }

  await assertNotSettled(
    record.taskId,
    record.serviceId
  );

  await requirePaymentAuthorization(record.id);
  await acquireExecutionLock(record.id);

  await assertNotSettled(
    record.taskId,
    record.serviceId
  );

  const wallet = createWalletClient({
    chain: foundry,
    account: record.operator as Address,
    transport: http((process.env.NEXORA_RPC_URL ?? "http://127.0.0.1:8545"), {
      retryCount: 0
    })
  });

  const args = [
    BigInt(record.senderId),
    BigInt(record.recipientId),
    BigInt(record.amountWei),
    record.purpose
  ] as const;

  const { request } =
    await publicClient.simulateContract({
      address: vault.address,
      abi: paymentAbi,
      functionName: "executePayment",
      account: record.operator as Address,
      args
    });

  await verifyChainIdentity();

  const approved = await requireMissionAuthorization(
    record.taskId
  );

  if (
    approved.task.status !== "pending" ||
    approved.authorization.agentId !== record.senderId ||
    approved.authorization.serviceId !== record.serviceId ||
    approved.authorization.recipientId !== record.recipientId ||
    approved.authorization.amountWei !== record.amountWei
  ) {
    throw new Error("Payment authorization mismatch");
  }

  await verifyChainIdentity();

  await requirePaymentAuthorization(record.id);
  await verifyChainIdentity();

  const hash = await wallet.writeContract(request);

  console.log("TRANSACTION HASH:", hash);

  await transitionSettlement(
    record.id, "submitted", hash
  );

  const receipt =
    await publicClient.waitForTransactionReceipt({
      hash,
      confirmations: 1,
      timeout: 30000
    });

  await verifyChainIdentity();

  if (receipt.transactionHash !== hash) {
    throw new Error("Transaction replacement detected");
  }

  if (receipt.status === "reverted") {
    await transitionSettlement(
      record.id, "reverted", hash
    );

    throw new Error("Transaction reverted");
  }

  const verified = await verifySettlementReceipt(
    record, hash
  );

  await transitionSettlement(
    record.id, "confirmed", hash
  );

  return verified;
}
