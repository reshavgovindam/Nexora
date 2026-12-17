
import type {
  Agent,
  EconomyState,
  PaymentRequest,
  Transaction,
} from "./types";

// ==========================================
// 01. GENESIS ECONOMY
// ==========================================

export function createInitialEconomy(): EconomyState {
  const agents: Agent[] = [
    {
      id: "agent-001",
      name: "Atlas",
      role: "research",
      status: "active",
      balance: 10000,
      totalSpent: 0,
      policy: {
        spendingLimit: 3000,
        allowedRecipients: ["agent-002", "agent-003"],
      },
    },
    {
      id: "agent-002",
      name: "Nova",
      role: "compute",
      status: "active",
      balance: 7500,
      totalSpent: 0,
      policy: {
        spendingLimit: 2500,
        allowedRecipients: ["agent-001", "agent-003"],
      },
    },
    {
      id: "agent-003",
      name: "Echo",
      role: "data",
      status: "active",
      balance: 5000,
      totalSpent: 0,
      policy: {
        spendingLimit: 2000,
        allowedRecipients: ["agent-001", "agent-002"],
      },
    },
  ];

  return {
    agents,
    transactions: [],
  };
}

// ==========================================
// 02. PAYMENT VALIDATION
// ==========================================

export function validatePayment(
  state: EconomyState,
  request: PaymentRequest
): string | null {
  const sender = state.agents.find(
    (agent) => agent.id === request.senderId
  );

  const recipient = state.agents.find(
    (agent) => agent.id === request.recipientId
  );

  if (!sender) {
    return "Sender does not exist";
  }

  if (!recipient) {
    return "Recipient does not exist";
  }

  if (sender.id === recipient.id) {
    return "Self-transfers are not allowed";
  }

  if (sender.status === "paused") {
    return "Sender wallet is paused";
  }

  if (
    !Number.isSafeInteger(request.amount) ||
    request.amount <= 0
  ) {
    return "Invalid payment amount";
  }

  if (request.amount > sender.balance) {
    return "Insufficient balance";
  }

  if (
    request.amount >
    sender.policy.spendingLimit - sender.totalSpent
  ) {
    return "Spending limit exceeded";
  }

  if (
    !sender.policy.allowedRecipients.includes(recipient.id)
  ) {
    return "Recipient is not authorized";
  }

  if (
    !Number.isSafeInteger(
      recipient.balance + request.amount
    )
  ) {
    return "Recipient balance overflow";
  }

  return null;
}

// ==========================================
// 03. TRANSACTION EXECUTION
// ==========================================

export function executePayment(
  state: EconomyState,
  request: PaymentRequest
): EconomyState {
  const reason = validatePayment(state, request);

  const transaction: Transaction = {
    id: crypto.randomUUID(),
    senderId: request.senderId,
    recipientId: request.recipientId,
    amount: request.amount,
    purpose: request.purpose,
    status: reason ? "rejected" : "approved",
    timestamp: Date.now(),
    ...(reason ? { reason } : {}),
  };

  // Rejected payments never modify balances.
  if (reason) {
    return {
      ...state,
      transactions: [
        transaction,
        ...state.transactions,
      ],
    };
  }

  // Update both participants.
  const agents = state.agents.map((agent) => {
    if (agent.id === request.senderId) {
      return {
        ...agent,
        balance: agent.balance - request.amount,
        totalSpent:
          agent.totalSpent + request.amount,
      };
    }

    if (agent.id === request.recipientId) {
      return {
        ...agent,
        balance: agent.balance + request.amount,
      };
    }

    return agent;
  });

  return {
    agents,
    transactions: [
      transaction,
      ...state.transactions,
    ],
  };
}

// ==========================================
// 04. EMERGENCY SECURITY CONTROLS
// ==========================================

export function pauseAgent(
  state: EconomyState,
  agentId: string
): EconomyState {
  return {
    ...state,
    agents: state.agents.map((agent) =>
      agent.id === agentId
        ? { ...agent, status: "paused" }
        : agent
    ),
  };
}

export function resumeAgent(
  state: EconomyState,
  agentId: string
): EconomyState {
  return {
    ...state,
    agents: state.agents.map((agent) =>
      agent.id === agentId
        ? { ...agent, status: "active" }
        : agent
    ),
  };
}

// ==========================================
// 05. ECONOMIC ANALYTICS
// ==========================================

export function getEconomyMetrics(state: EconomyState) {
  return {
    totalCapital: state.agents.reduce(
      (total, agent) => total + agent.balance,
      0
    ),

    totalAgents: state.agents.length,

    activeAgents: state.agents.filter(
      (agent) => agent.status === "active"
    ).length,

    pausedAgents: state.agents.filter(
      (agent) => agent.status === "paused"
    ).length,

    totalTransactions: state.transactions.length,

    approvedTransactions: state.transactions.filter(
      (transaction) => transaction.status === "approved"
    ).length,

    rejectedTransactions: state.transactions.filter(
      (transaction) => transaction.status === "rejected"
    ).length,

    transactionVolume: state.transactions
      .filter(
        (transaction) => transaction.status === "approved"
      )
      .reduce(
        (total, transaction) => total + transaction.amount,
        0
      ),
  };
}
