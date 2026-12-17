
export type AgentRole =
  | "research"
  | "compute"
  | "data"
  | "security";

export type AgentStatus =
  | "active"
  | "paused";

export interface SpendingPolicy {
  spendingLimit: number;
  allowedRecipients: string[];
}

export interface Agent {
  id: string;
  name: string;
  role: AgentRole;
  status: AgentStatus;
  balance: number;
  totalSpent: number;
  policy: SpendingPolicy;
}

export interface PaymentRequest {
  senderId: string;
  recipientId: string;
  amount: number;
  purpose: string;
}

export interface Transaction {
  id: string;
  senderId: string;
  recipientId: string;
  amount: number;
  purpose: string;
  status: "approved" | "rejected";
  reason?: string;
  timestamp: number;
}

export interface EconomyState {
  agents: Agent[];
  transactions: Transaction[];
}
