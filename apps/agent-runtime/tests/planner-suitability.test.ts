import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getTask: vi.fn(),
  observeAgent: vi.fn(),
  isRecipientAllowed: vi.fn(),
  discoverDeliverableServices: vi.fn(),
  isSettlementImplemented: vi.fn(),
  validatePurchase: vi.fn(),
  generateDecision: vi.fn(),
  getAgentMemory: vi.fn(),
  listSettlements: vi.fn()
}));

vi.mock("../src/tasks/store.js", () => ({
  getTask: mocks.getTask
}));

vi.mock("../src/blockchain/observe.js", () => ({
  observeAgent: mocks.observeAgent
}));

vi.mock("../src/blockchain/permissions.js", () => ({
  isRecipientAllowed: mocks.isRecipientAllowed
}));

vi.mock("../src/services/capabilities.js", () => ({
  discoverDeliverableServices: mocks.discoverDeliverableServices,
  isSettlementImplemented: mocks.isSettlementImplemented
}));

vi.mock("../src/policies/validate.js", () => ({
  validatePurchase: mocks.validatePurchase
}));

vi.mock("../src/brain/providers/ollama.js", () => ({
  generateDecision: mocks.generateDecision
}));

vi.mock("../src/memory/store.js", () => ({
  getAgentMemory: mocks.getAgentMemory
}));

vi.mock("../src/settlement/journal.js", () => ({
  listSettlements: mocks.listSettlements
}));

import { generateTaskPlan } from "../src/planning/planner.js";

const task = {
  id: "72816416-166f-4d8f-9cd8-3e5dd4f07010",
  agentId: "1",
  objective: "Evaluate decentralized AI payment infrastructure.",
  budgetWei: "50000000000000000",
  spentWei: "0",
  status: "pending"
};

const nova = {
  id: "nova-inference",
  name: "AI inference",
  description: "Reasoning and analysis",
  providerId: 2n,
  price: 15000000000000000n
};

const echo = {
  id: "echo-research-data",
  name: "Synthetic dataset",
  description: "Renewable energy demonstration data",
  providerId: 3n,
  price: 10000000000000000n
};

function modelPlan(serviceId: string) {
  return {
    summary: "Analyze the supplied objective.",
    steps: [
      {
        action: "purchase_service",
        serviceId,
        description: "Acquire the required service."
      },
      {
        action: "analyze",
        description: "Analyze the objective."
      },
      {
        action: "deliver",
        description: "Deliver a structured report."
      }
    ],
    completionCriteria: "Produce a relevant report."
  };
}

beforeEach(() => {
  vi.resetAllMocks();

  mocks.getTask.mockResolvedValue(task);

  mocks.observeAgent.mockResolvedValue({
    identity: {
      id: 1n,
      name: "Atlas",
      role: "research",
      personality: "Analytical"
    },
    status: "active",
    blockNumber: 17n,
    finances: {
      balance: 1000000000000000000n,
      remainingBudget: 300000000000000000n
    }
  });

  mocks.discoverDeliverableServices.mockReturnValue([nova, echo]);
  mocks.isSettlementImplemented.mockReturnValue(true);
  mocks.isRecipientAllowed.mockResolvedValue(true);
  mocks.validatePurchase.mockReturnValue({ approved: true });
  mocks.getAgentMemory.mockResolvedValue([]);
  mocks.listSettlements.mockResolvedValue([]);
});

describe("Planner service suitability", () => {
  it("excludes Echo from unrelated objectives", async () => {
    mocks.generateDecision.mockResolvedValue(
      modelPlan("nova-inference")
    );

    const plan = await generateTaskPlan(task.id);

    const context = JSON.parse(
      mocks.generateDecision.mock.calls[0][1]
    );

    expect(context.eligibleServices.map(
      (service: { id: string }) => service.id
    )).toEqual(["nova-inference"]);

    expect(plan.totalCostWei).toBe("15000000000000000");
  });

  it("rejects an unsuitable service selected by the AI", async () => {
    mocks.generateDecision.mockResolvedValue(
      modelPlan("echo-research-data")
    );

    await expect(generateTaskPlan(task.id))
      .rejects.toThrow("Ineligible service");
  });

  it("allows Echo for explicit demonstration datasets", async () => {
    mocks.getTask.mockResolvedValue({
      ...task,
      objective: "Analyze a synthetic renewable energy dataset."
    });

    mocks.generateDecision.mockResolvedValue(
      modelPlan("echo-research-data")
    );

    const plan = await generateTaskPlan(task.id);

    expect(plan.totalCostWei).toBe("10000000000000000");
  });

  it("fails before inference when no suitable service exists", async () => {
    mocks.discoverDeliverableServices.mockReturnValue([echo]);

    await expect(generateTaskPlan(task.id))
      .rejects.toThrow("No eligible service matches mission scope");

    expect(mocks.generateDecision).not.toHaveBeenCalled();
  });
});
