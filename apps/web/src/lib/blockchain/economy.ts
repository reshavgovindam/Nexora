import type { Address } from "viem";

import { publicClient } from "./client";
import {
  registryContract,
  vaultContract,
} from "./contracts";

export interface ChainAgent {
  id: bigint;
  name: string;
  owner: Address;
  operator: Address;
  role: number;
  status: number;
  registeredAt: bigint;
  balance: bigint;
  spendingLimit: bigint;
  totalSpent: bigint;
  remainingBudget: bigint;
}

interface RegistryAgent {
  id: bigint;
  name: string;
  owner: Address;
  operator: Address;
  role: number;
  status: number;
  registeredAt: bigint;
}

interface VaultData {
  balance: bigint;
  spendingLimit: bigint;
  totalSpent: bigint;
}

export interface ChainEconomy {
  chainId: number;
  blockNumber: bigint;
  agents: ChainAgent[];
  totalCapital: bigint;
  settlementVolume: bigint;
  activeAgents: number;
  pausedAgents: number;
}

export async function readEconomy(): Promise<ChainEconomy> {
  const chainId = await publicClient.getChainId();

  if (chainId !== 31337) {
    throw new Error("Unexpected blockchain network");
  }

  const blockNumber = await publicClient.getBlockNumber();

  const [countResult, capitalResult, volumeResult] =
    await Promise.all([
      publicClient.readContract({
        ...registryContract,
        functionName: "agentCount",
        blockNumber,
      }),

      publicClient.readContract({
        ...vaultContract,
        functionName: "getTotalManagedCapital",
        blockNumber,
      }),

      publicClient.readContract({
        ...vaultContract,
        functionName: "totalSettlementVolume",
        blockNumber,
      }),
    ]);

  const count = countResult as bigint;
  const agents: ChainAgent[] = [];

  for (
    let id = BigInt(1);
    id <= count;
    id += BigInt(1)
  ) {
    const [agentResult, vaultResult] = await Promise.all([
      publicClient.readContract({
        ...registryContract,
        functionName: "getAgent",
        args: [id],
        blockNumber,
      }),

      publicClient.readContract({
        ...vaultContract,
        functionName: "getVault",
        args: [id],
        blockNumber,
      }),
    ]);

    const agent = agentResult as RegistryAgent;
    const vault = vaultResult as VaultData;

    agents.push({
      ...agent,
      balance: vault.balance,
      spendingLimit: vault.spendingLimit,
      totalSpent: vault.totalSpent,
      remainingBudget:
        vault.spendingLimit - vault.totalSpent,
    });
  }

  return {
    chainId,
    blockNumber,
    agents,
    totalCapital: capitalResult as bigint,
    settlementVolume: volumeResult as bigint,
    activeAgents: agents.filter(
      (agent) => agent.status === 0
    ).length,
    pausedAgents: agents.filter(
      (agent) => agent.status === 1
    ).length,
  };
}
