import {
  publicClient,
  registry,
  vault
} from "./client.js";

import { getIdentity } from "../agents/identities.js";

import type {
  AgentObservation
} from "../agents/types.js";

export async function observeAgent(
  id: bigint
): Promise<AgentObservation> {
  const chainId = await publicClient.getChainId();

  if (chainId !== 31337) {
    throw new Error("Unexpected blockchain network");
  }

  const blockNumber =
    await publicClient.getBlockNumber();

  const [agent, finances] = await Promise.all([
    publicClient.readContract({
      ...registry,
      functionName: "getAgent",
      args: [id],
      blockNumber
    }),
    publicClient.readContract({
      ...vault,
      functionName: "getVault",
      args: [id],
      blockNumber
    })
  ]);

  const identity = getIdentity(id);

  const roles = [
    "research",
    "compute",
    "data",
    "security"
  ];

  if (
    agent.name !== identity.name ||
    roles[agent.role] !== identity.role
  ) {
    throw new Error("Agent identity mismatch");
  }

  if (agent.status !== 0 && agent.status !== 1) {
    throw new Error("Unknown agent status");
  }

  if (finances.totalSpent > finances.spendingLimit) {
    throw new Error("Invalid financial state");
  }

  return {
    identity,
    status: agent.status === 0
      ? "active"
      : "paused",
    owner: agent.owner,
    operator: agent.operator,
    finances: {
      balance: finances.balance,
      spendingLimit: finances.spendingLimit,
      totalSpent: finances.totalSpent,
      remainingBudget:
        finances.spendingLimit - finances.totalSpent
    },
    blockNumber
  };
}
