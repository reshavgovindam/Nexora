import {
  createPublicClient,
  http,
  parseAbi
} from "viem";

import { foundry } from "viem/chains";

export const publicClient = createPublicClient({
  chain: foundry,
  transport: http((process.env.NEXORA_RPC_URL ?? "http://127.0.0.1:8545"))
});

export const registry = {
  address:
    "0x5FbDB2315678afecb367f032d93F642f64180aa3",
  abi: parseAbi([
    "function agentCount() view returns (uint256)",
    "function getAgent(uint256 agentId) view returns ((uint256 id, string name, address owner, address operator, uint8 role, uint8 status, uint256 registeredAt))"
  ])
} as const;

export const vault = {
  address:
    "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9",
  abi: parseAbi([
    "function getVault(uint256 agentId) view returns ((uint256 balance, uint256 spendingLimit, uint256 totalSpent))",
    "function isRecipientAllowed(uint256 agentId, uint256 recipientId) view returns (bool)"
  ])
} as const;
