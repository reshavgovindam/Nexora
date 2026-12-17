import { formatEther } from "viem";

import type {
  AgentObservation,
  AgentService
} from "../agents/types.js";

import type {
  MemoryRecord
} from "../memory/types.js";

export function buildContext(
  agent: AgentObservation,
  services: AgentService[],
  memories: MemoryRecord[]
): string {
  return JSON.stringify({
    identity: {
      id: agent.identity.id.toString(),
      name: agent.identity.name,
      role: agent.identity.role,
      personality: agent.identity.personality,
      objectives: agent.identity.objectives
    },

    status: agent.status,

    blockchain: {
      blockNumber: agent.blockNumber.toString(),
      balanceETH: formatEther(agent.finances.balance),
      remainingBudgetETH: formatEther(
        agent.finances.remainingBudget
      ),
      totalSpentETH: formatEther(
        agent.finances.totalSpent
      )
    },

    recentMemories: memories.slice(-5),

    eligibleServices: services.map(service => ({
      id: service.id,
      name: service.name,
      category: service.category,
      description: service.description,
      providerId: service.providerId.toString(),
      priceETH: formatEther(service.price)
    }))
  });
}
