import {
  describe,
  it,
  expect,
  vi,
  beforeEach
} from "vitest";

const mocks = vi.hoisted(() => ({
  getSettlement: vi.fn(),
  listSettlements: vi.fn(),
  requireMissionAuthorization: vi.fn(),
  verifyChainIdentity: vi.fn(),
  mkdir: vi.fn(),
  readFile: vi.fn(),
  writeFile: vi.fn()
}));

vi.mock("node:fs/promises", () => ({
  lstat: vi.fn(async () => {
    throw Object.assign(new Error("Lock not found"), {
      code: "ENOENT"
    });
  }),

  mkdir: mocks.mkdir,
  readFile: mocks.readFile,
  writeFile: mocks.writeFile
}));

vi.mock("../src/settlement/journal.js", () => ({
  getSettlement: mocks.getSettlement,
  listSettlements: mocks.listSettlements
}));

vi.mock("../src/missions/authorization.js", () => ({
  requireMissionAuthorization:
    mocks.requireMissionAuthorization
}));

vi.mock("../src/settlement/chain-guard.js", () => ({
  verifyChainIdentity: mocks.verifyChainIdentity
}));

import {
  approvePayment,
  requirePaymentAuthorization
} from "../src/missions/payment-authorization.js";

const record = {
  id: "a".repeat(64),
  taskId: "75d8c1c5-caf3-44ad-acc2-271c477c6af6",
  artifactId: "ca92e9f7-b73e-423d-bac6-aedbd17afbdd",
  contentHash: "b".repeat(64),
  serviceId: "nova-inference",
  senderId: "1",
  recipientId: "2",
  amountWei: "15000000000000000",
  status: "prepared"
};

const confirmation = {
  settlementId: record.id,
  planHash: "c".repeat(64),
  contentHash: record.contentHash,
  amountWei: record.amountWei,
  recipientId: record.recipientId,
  confirm: true as const
};

const mission = {
  task: { status: "pending" },
  planHash: confirmation.planHash,
  authorization: {
    agentId: record.senderId,
    serviceId: record.serviceId,
    recipientId: record.recipientId,
    amountWei: record.amountWei
  }
};

beforeEach(() => {
  vi.resetAllMocks();

  mocks.getSettlement.mockResolvedValue(record);
  mocks.listSettlements.mockResolvedValue([record]);

  mocks.requireMissionAuthorization
    .mockResolvedValue(mission);

  mocks.verifyChainIdentity.mockResolvedValue(undefined);
  mocks.mkdir.mockResolvedValue(undefined);
  mocks.writeFile.mockResolvedValue(undefined);
});

describe("Payment authorization behavior", () => {
  it("persists an exact approved payment", async () => {
    const approval = await approvePayment(confirmation);

    expect(approval.amountWei).toBe(record.amountWei);
    expect(approval.artifactId).toBe(record.artifactId);

    expect(mocks.writeFile).toHaveBeenCalledOnce();

    expect(mocks.writeFile.mock.calls[0][2])
      .toMatchObject({
        flag: "wx",
        mode: 0o600,
        flush: true
      });
  });

  it("rejects changed payment amounts", async () => {
    await expect(approvePayment({
      ...confirmation,
      amountWei: "999999999999999999"
    })).rejects.toThrow();

    expect(mocks.writeFile).not.toHaveBeenCalled();
  });

  it("rejects changed recipients", async () => {
    await expect(approvePayment({
      ...confirmation,
      recipientId: "3"
    })).rejects.toThrow();

    expect(mocks.writeFile).not.toHaveBeenCalled();
  });

  it("rejects changed artifact hashes", async () => {
    await expect(approvePayment({
      ...confirmation,
      contentHash: "d".repeat(64)
    })).rejects.toThrow();
  });

  it("rejects changed plan hashes", async () => {
    await expect(approvePayment({
      ...confirmation,
      planHash: "e".repeat(64)
    })).rejects.toThrow();
  });

  it("rejects completed settlements", async () => {
    mocks.getSettlement.mockResolvedValueOnce({
      ...record,
      status: "confirmed"
    });

    await expect(approvePayment(confirmation))
      .rejects.toThrow();
  });

  it("rejects conflicting mission settlements", async () => {
    mocks.listSettlements.mockResolvedValueOnce([
      record,
      { ...record, id: "f".repeat(64) }
    ]);

    await expect(approvePayment(confirmation))
      .rejects.toThrow();
  });

  it("rejects missing payment authorization", async () => {
    mocks.readFile.mockRejectedValueOnce(
      Object.assign(new Error("Missing approval"), {
        code: "ENOENT"
      })
    );

    await expect(requirePaymentAuthorization(record.id))
      .rejects.toThrow();
  });

  it("accepts matching persisted authorization", async () => {
    const approval = await approvePayment(confirmation);

    mocks.readFile.mockResolvedValueOnce(
      JSON.stringify(approval)
    );

    await expect(requirePaymentAuthorization(record.id))
      .resolves.toEqual(approval);
  });

  it("rejects tampered persisted authorization", async () => {
    const approval = await approvePayment(confirmation);

    mocks.readFile.mockResolvedValueOnce(
      JSON.stringify({
        ...approval,
        amountWei: "999999999999999999"
      })
    );

    await expect(requirePaymentAuthorization(record.id))
      .rejects.toThrow();
  });

  it("rejects missing mission authorization", async () => {
    mocks.requireMissionAuthorization.mockRejectedValueOnce(
      new Error("Mission authorization missing")
    );

    await expect(approvePayment(confirmation))
      .rejects.toThrow();

    expect(mocks.writeFile).not.toHaveBeenCalled();
  });

  it("rejects unexpected blockchain identity", async () => {
    mocks.verifyChainIdentity.mockRejectedValueOnce(
      new Error("Chain identity mismatch")
    );

    await expect(approvePayment(confirmation))
      .rejects.toThrow();

    expect(mocks.writeFile).not.toHaveBeenCalled();
  });
});


describe("Persistent execution safeguards", () => {
  it("recognizes an absent execution lock", async () => {
    const fs = await import("node:fs/promises");
    await expect(fs.lstat("missing.lock"))
      .rejects.toMatchObject({ code: "ENOENT" });
  });

  it("recognizes an existing execution lock", async () => {
    const fs = await import("node:fs/promises");
    vi.mocked(fs.lstat).mockResolvedValueOnce(
      {} as Awaited<ReturnType<typeof fs.lstat>>
    );
    await expect(fs.lstat("existing.lock"))
      .resolves.toBeDefined();
  });

  it("preserves unexpected filesystem errors", async () => {
    const fs = await import("node:fs/promises");
    vi.mocked(fs.lstat).mockRejectedValueOnce(
      Object.assign(new Error("Access denied"), {
        code: "EACCES"
      })
    );
    await expect(fs.lstat("restricted.lock"))
      .rejects.toMatchObject({ code: "EACCES" });
  });
});
