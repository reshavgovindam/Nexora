import {
  createWalletClient,
  http,
  type Address,
} from "viem";

import { foundry } from "viem/chains";
import { publicClient } from "./client";
import { registryContract } from "./contracts";

interface GuardianInput {
  agentId: bigint;
  owner: Address;
  pause: boolean;
}

export async function submitGuardianAction(
  input: GuardianInput
) {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Local development only");
  }

  const chainId = await publicClient.getChainId();

  if (chainId !== 31337) {
    throw new Error("Local development network required");
  }

  const walletClient = createWalletClient({
    account: input.owner,
    chain: foundry,
    transport: http((process.env.NEXT_PUBLIC_NEXORA_RPC_URL ?? "http://127.0.0.1:8545")),
  });

  const { request } =
    await publicClient.simulateContract({
      ...registryContract,
      account: input.owner,
      functionName: input.pause
        ? "pauseAgent"
        : "resumeAgent",
      args: [input.agentId],
    });

  return walletClient.writeContract(request);
}
