import {
  describe,
  it,
  expect,
  vi,
  beforeEach
} from "vitest";

import { Readable } from "node:stream";
import type { IncomingMessage } from "node:http";

const mocks = vi.hoisted(() => ({
  createTask: vi.fn(),
  planMission: vi.fn(),
  executeMission: vi.fn(),
  recoverMission: vi.fn(),
  approveMission: vi.fn(),
  requireMissionAuthorization: vi.fn(),
  inspectMissionPlan: vi.fn()
}));

vi.mock("../src/tasks/create.js", () => ({
  createTask: mocks.createTask
}));

vi.mock("../src/missions/orchestrator.js", () => ({
  planMission: mocks.planMission,
  executeMission: mocks.executeMission,
  recoverMission: mocks.recoverMission
}));

vi.mock("../src/missions/authorization.js", () => ({
  approveMission: mocks.approveMission,
  requireMissionAuthorization:
    mocks.requireMissionAuthorization,
  inspectMissionPlan: mocks.inspectMissionPlan
}));

import {
  handleMissionRequest
} from "../src/api/missions.js";

const taskId =
  "75d8c1c5-caf3-44ad-acc2-271c477c6af6";

const planHash = "a".repeat(64);

function request(
  method: string,
  body: unknown = {},
  contentType = "application/json"
) {
  return Object.assign(
    Readable.from([
      Buffer.from(JSON.stringify(body))
    ]),
    {
      method,
      headers: {
        "content-type": contentType
      }
    }
  ) as unknown as IncomingMessage;
}

function route(
  action: string,
  body: unknown = {}
) {
  return handleMissionRequest(
    request("POST", body),
    ["tasks", taskId, action]
  );
}

beforeEach(() => {
  vi.resetAllMocks();

  mocks.createTask.mockResolvedValue({
    id: taskId,
    status: "pending"
  });

  mocks.planMission.mockResolvedValue({
    plan: {},
    planHash
  });

  mocks.approveMission.mockResolvedValue({
    taskId,
    planHash
  });

  mocks.requireMissionAuthorization
    .mockResolvedValue({
      planHash,
      authorization: { taskId, planHash }
    });

  mocks.inspectMissionPlan.mockResolvedValue({
    plan: {},
    planHash
  });

  mocks.executeMission.mockResolvedValue({
    status: "completed"
  });

  mocks.recoverMission.mockResolvedValue({
    status: "completed"
  });
});

describe("Mission API", () => {
  it("creates a valid mission", async () => {
    const result = await handleMissionRequest(
      request("POST", {
        agentId: "1",
        objective: "Analyze decentralized AI infrastructure",
        budgetETH: "0.05"
      }),
      ["tasks"]
    );

    expect(result?.status).toBe(201);
    expect(mocks.createTask).toHaveBeenCalledOnce();
  });

  it("rejects unsupported agents", async () => {
    await expect(handleMissionRequest(
      request("POST", {
        agentId: "99",
        objective: "Analyze decentralized AI infrastructure",
        budgetETH: "0.05"
      }),
      ["tasks"]
    )).rejects.toThrow();

    expect(mocks.createTask).not.toHaveBeenCalled();
  });

  it("rejects malformed task IDs", async () => {
    await expect(handleMissionRequest(
      request("POST"),
      ["tasks", "invalid", "plan"]
    )).rejects.toThrow();
  });

  it("generates a mission plan", async () => {
    const result = await route("plan");

    expect(result?.status).toBe(201);
    expect(mocks.planMission)
      .toHaveBeenCalledWith(taskId);
  });

  it("approves the exact plan hash", async () => {
    const result = await route("approve", {
      planHash
    });

    expect(result?.status).toBe(201);
    expect(mocks.approveMission)
      .toHaveBeenCalledWith(taskId, planHash);
  });

  it("rejects malformed approval hashes", async () => {
    await expect(route("approve", {
      planHash: "invalid"
    })).rejects.toThrow();

    expect(mocks.approveMission)
      .not.toHaveBeenCalled();
  });

  it("rejects execution without confirmation", async () => {
    await expect(route("execute", {
      planHash
    })).rejects.toThrow();

    expect(mocks.executeMission)
      .not.toHaveBeenCalled();
  });

  it("rejects false confirmation", async () => {
    await expect(route("execute", {
      planHash,
      confirm: false
    })).rejects.toThrow();

    expect(mocks.executeMission)
      .not.toHaveBeenCalled();
  });

  it("rejects execution without authorization", async () => {
    mocks.requireMissionAuthorization
      .mockRejectedValueOnce(
        new Error("Authorization missing")
      );

    await expect(route("execute", {
      planHash,
      confirm: true
    })).rejects.toThrow();

    expect(mocks.executeMission)
      .not.toHaveBeenCalled();
  });

  it("rejects changed plan hashes", async () => {
    await expect(route("execute", {
      planHash: "b".repeat(64),
      confirm: true
    })).rejects.toThrow();

    expect(mocks.executeMission)
      .not.toHaveBeenCalled();
  });

  it("routes explicitly confirmed execution", async () => {
    const result = await route("execute", {
      planHash,
      confirm: true
    });

    expect(result?.status).toBe(200);
    expect(mocks.executeMission)
      .toHaveBeenCalledWith(taskId);
  });

  it("routes recovery without execution", async () => {
    const result = await route("recover");

    expect(result?.status).toBe(200);
    expect(mocks.recoverMission)
      .toHaveBeenCalledWith(taskId);

    expect(mocks.executeMission)
      .not.toHaveBeenCalled();
  });

  it("rejects oversized request bodies", async () => {
    await expect(route("plan", {
      padding: "x".repeat(17000)
    })).rejects.toThrow();
  });

  it("rejects unsupported content types", async () => {
    await expect(handleMissionRequest(
      request("POST", {}, "text/plain"),
      ["tasks", taskId, "plan"]
    )).rejects.toThrow();
  });

  it("rejects unexpected execution fields", async () => {
    await expect(route("execute", {
      planHash,
      confirm: true,
      amountWei: "999999999999999999"
    })).rejects.toThrow();

    expect(mocks.executeMission)
      .not.toHaveBeenCalled();
  });

  it("returns null for unrelated routes", async () => {
    const result = await handleMissionRequest(
      request("GET"),
      ["health"]
    );

    expect(result).toBeNull();
  });

  it("exposes the plan review hash", async () => {
    const result = await handleMissionRequest(
      request("GET"),
      ["tasks", taskId, "plan-review"]
    );

    expect(result?.body).toMatchObject({
      planHash
    });
  });

  it("blocks concurrent mission operations", async () => {
    let release!: () => void;
    let entered!: () => void;

    const started = new Promise<void>(
      resolve => { entered = resolve; }
    );

    mocks.planMission.mockImplementationOnce(
      () => new Promise(resolve => {
        release = () => resolve({
          plan: {},
          planHash
        });

        entered();
      })
    );

    const first = route("plan");

    await started;

    try {
      await expect(route("recover"))
        .rejects.toThrow("Mission is busy");

      expect(mocks.recoverMission)
        .not.toHaveBeenCalled();
    } finally {
      release();
      await first;
    }
  });
});
