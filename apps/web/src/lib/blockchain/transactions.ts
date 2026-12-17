import {
  createWalletClient,
  http,
  parseEther,
  type Address,
} from "viem";

import { foundry } from "viem/chains";

import { publicClient } from "./client";
import { vaultContract } from "./contracts";

const RPC_URL = (process.env.NEXT_PUBLIC_NEXORA_RPC_URL ?? "http://127.0.0.1:8545");

export interface PaymentInput {
  senderId: bigint;
  recipientId: bigint;
  operator: Address;
  amount: string;
  purpose: string;
}

export async function submitPayment(
  input: PaymentInput
) {
  const chainId = await publicClient.getChainId();

  if (chainId !== 31337) {
    throw new Error("Local development network required");
  }

  if (
    !/^\d+(\.\d{1,18})?$/.test(input.amount)
  ) {
    throw new Error("Invalid ETH amount");
  }

  const amount = parseEther(input.amount);

  if (amount <= BigInt(0)) {
    throw new Error("Amount must be positive");
  }

  if (input.senderId === input.recipientId) {
    throw new Error("Self-payment is not allowed");
  }

  const purpose = input.purpose.trim();

  if (!purpose || purpose.length > 120) {
    throw new Error("Invalid payment purpose");
  }

  const walletClient = createWalletClient({
    account: input.operator,
    chain: foundry,
    transport: http(RPC_URL),
  });

  const { request } =
    await publicClient.simulateContract({
      ...vaultContract,
      account: input.operator,
      functionName: "executePayment",
      args: [
        input.senderId,
        input.recipientId,
        amount,
        purpose,
      ],
    });

  const hash = await walletClient.writeContract(request);

  return hash;
}

export async function confirmPayment(
  hash: `0x${string}`
) {
  const receipt =
    await publicClient.waitForTransactionReceipt({
      hash,
      confirmations: 1,
    });

  if (receipt.status !== "success") {
    throw new Error("Settlement reverted on-chain");
  }

  return receipt;
}
