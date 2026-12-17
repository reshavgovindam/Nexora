
export interface SettlementRecord {
  id: string;
  taskId: string;
  artifactId: string;
  serviceId: string;
  senderId: string;
  recipientId: string;
  amountWei: string;
  contentHash: string;
  status: "prepared" | "submitted" | "confirmed" | "reverted";
  transactionHash?: string;
}

export interface PaymentResult {
  task: Mission;
  settlementId: string;
  transactionHash: string;
  reportHash: string;
  remainingBudget: string;
}

export interface Mission {
  id: string;
  agentId: string;
  objective: string;
  budgetWei: string;
  spentWei: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface MissionStep {
  action: string;
  description: string;
  serviceId?: string;
  recipientId?: string;
  costWei: string;
}

export interface MissionPlan {
  taskId: string;
  agentId: string;
  objective: string;
  summary: string;
  totalCostWei: string;
  completionCriteria: string;
  steps: MissionStep[];
}

export interface PlanReview {
  plan: MissionPlan;
  planHash: string;
}

export interface PreparedMission {
  taskId: string;
  settlementId: string;
  artifactId: string;
  contentHash: string;
  amountWei: string;
  recipientId: string;
  planHash: string;
  status: "awaiting-payment-approval";
}

async function request<T>(
  path: string,
  body?: unknown
): Promise<T> {
  const response = await fetch(`/api/runtime/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: body === undefined
      ? undefined
      : JSON.stringify(body),
    cache: "no-store"
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error ?? "Runtime request failed"
    );
  }

  return data as T;
}

export const missionClient = {
  authorization: (id: string) =>
    request<{
      authorization: { planHash: string }
    }>(`tasks/${id}/authorization`),

  pay: (id: string, prepared: PreparedMission) =>
    request<PaymentResult>(`tasks/${id}/pay`, {
      settlementId: prepared.settlementId,
      planHash: prepared.planHash,
      contentHash: prepared.contentHash,
      amountWei: prepared.amountWei,
      recipientId: prepared.recipientId,
      confirm: true
    }),

  health: () => request<{
    status: string;
    mode: string;
  }>("health"),

  list: () => request<{
    tasks: Mission[];
  }>("tasks"),

  create: (
    agentId: string,
    objective: string,
    budgetETH: string
  ) => request<{ task: Mission }>("tasks", {
    agentId,
    objective,
    budgetETH
  }),

  plan: (id: string) =>
    request<PlanReview>(`tasks/${id}/plan`, {}),

  historicalPlan: (id: string) =>
    request<{ plan: MissionPlan }>(`tasks/${id}/plan`),

  review: (id: string) =>
    request<PlanReview>(`tasks/${id}/plan-review`),

  approve: (id: string, planHash: string) =>
    request(`tasks/${id}/approve`, { planHash }),

  prepare: (id: string, planHash: string) =>
    request<PreparedMission>(`tasks/${id}/execute`, {
      planHash,
      confirm: true
    }),

  report: (id: string) =>
    request<{ report: string }>(`tasks/${id}/report`),

  artifact: (id: string) =>
    request<{ artifact: unknown }>(`artifacts/${id}`),

  detail: (id: string) =>
    request<{
      task: Mission;
      settlements: SettlementRecord[];
      missionState?: {
        planExists: boolean;
        authorizationExists: boolean;
        executionAttempted: boolean;
        reportExists: boolean;
      };
      paymentStates: {
        settlementId: string;
        approvalExists: boolean;
        executionAttempted: boolean;
      }[];
      paymentsEnabled: boolean;
    }>(`tasks/${id}`),

  recover: (id: string) =>
    request(`tasks/${id}/recover`, {})
};
