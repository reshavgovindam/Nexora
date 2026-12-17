export interface MemoryRecord {
  id: string;
  agentId: string;
  agentName: string;
  blockNumber: string;
  timestamp: string;

  type:
    | "observation"
    | "decision"
    | "execution"
    | "reflection";

  outcome:
    | "observed"
    | "proposed"
    | "confirmed"
    | "rejected"
    | "idle";

  serviceId?: string;
  recipientId?: string;
  amountWei?: string;
  transactionHash?: string;

  description: string;
}
