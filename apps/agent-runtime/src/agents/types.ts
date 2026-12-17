import type { Address } from "viem";

export type AgentRole =
  | "research"
  | "compute"
  | "data"
  | "security";

export type AgentStatus =
  | "active"
  | "paused";

export interface AgentIdentity {
  id: bigint;
  name: string;
  role: AgentRole;
  personality: string;
  objectives: string[];
}

export interface AgentFinancialState {
  balance: bigint;
  spendingLimit: bigint;
  totalSpent: bigint;
  remainingBudget: bigint;
}

export interface AgentObservation {
  identity: AgentIdentity;
  status: AgentStatus;
  owner: Address;
  operator: Address;
  finances: AgentFinancialState;
  blockNumber: bigint;
}

export interface AgentService {
  id: string;
  providerId: bigint;
  name: string;
  description: string;
  price: bigint;
  category: AgentRole;
}

export type AgentDecision =
  | {
      type: "idle";
      reason: string;
    }
  | {
      type: "purchase_service";
      serviceId: string;
      recipientId: bigint;
      amount: bigint;
      reason: string;
    };
