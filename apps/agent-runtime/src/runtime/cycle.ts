import {
  observeAgent
} from "../blockchain/observe.js";

import {
  isRecipientAllowed
} from "../blockchain/permissions.js";

import { decide } from "../brain/decide.js";
import { reason } from "../brain/reason.js";

import {
  rememberDecision
} from "../memory/remember.js";

import {
  getAgentMemory,
  hasConfirmedPurchase
} from "../memory/store.js";

import type {
  AgentService
} from "../agents/types.js";

export async function runCognitiveCycle(
  agentId: bigint
) {
  const observation = await observeAgent(agentId);

  const memories = await getAgentMemory(agentId);

  const useAI = process.env.NEXORA_AI === "true";

  const isAllowed = async (
    service: AgentService
  ): Promise<boolean> => {

    if (await hasConfirmedPurchase(
      agentId,
      service.id
    )) {
      return false;
    }

    return isRecipientAllowed(
      agentId,
      service.providerId,
      observation.blockNumber
    );
  };

  const decision = useAI
    ? await reason(observation, memories, isAllowed)
    : await decide(observation, isAllowed);

  await rememberDecision(observation, decision);

  return {
    observation,
    decision,
    previousMemories: memories.length,
    intelligence: useAI ? "ollama" : "rules",
    mode: "dry-run" as const,
    timestamp: new Date().toISOString()
  };
}
