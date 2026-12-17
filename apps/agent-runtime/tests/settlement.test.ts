import {
  describe, it, expect, beforeEach, afterEach
} from "vitest";

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  settlementId,
  savePreparedSettlement,
  getSettlement,
  listSettlements
} from "../src/settlement/journal.js";

import {
  settlementSchema,
  type SettlementRecord
} from "../src/settlement/schema.js";

const taskId = "d8e7c4e5-9852-41e9-93dd-93f21f2c0a81";
const artifactId = "e8e352f9-7508-446d-a36b-3849edb79f63";
const vault = "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9";
const service = "echo-research-data";

function fixture(): SettlementRecord {
  const now = new Date().toISOString();

  return {
    id: settlementId(31337, vault, taskId, service),
    taskId,
    artifactId,
    serviceId: service,
    senderId: "1",
    recipientId: "3",
    amountWei: "10000000000000000",
    contentHash: "a".repeat(64),
    chainId: 31337,
    vaultAddress: vault,
    operator: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    purpose: "test settlement",
    status: "prepared",
    createdAt: now,
    updatedAt: now
  };
}

describe("Nexora settlement security", () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(
      join(tmpdir(), "nexora-settlement-")
    );
  });

  afterEach(async () => {
    await rm(directory, {
      recursive: true,
      force: true
    });
  });

  it("generates deterministic settlement IDs", () => {
    expect(fixture().id).toBe(fixture().id);
  });

  it("normalizes vault address casing", () => {
    expect(
      settlementId(31337, vault.toLowerCase(), taskId, service)
    ).toBe(fixture().id);
  });

  it("separates different services", () => {
    expect(
      settlementId(31337, vault, taskId, "another-service")
    ).not.toBe(fixture().id);
  });

  it("persists prepared settlements", async () => {
    const record = fixture();

    await savePreparedSettlement(record, directory);

    expect(
      await getSettlement(record.id, directory)
    ).toEqual(record);
  });

  it("rejects duplicate preparation", async () => {
    const record = fixture();

    await savePreparedSettlement(record, directory);

    await expect(
      savePreparedSettlement(record, directory)
    ).rejects.toThrow("Settlement already exists");
  });

  it("rejects duplicates with another artifact", async () => {
    const record = fixture();

    await savePreparedSettlement(record, directory);

    await expect(
      savePreparedSettlement({
        ...record,
        artifactId: "4341627d-2729-4c14-8ed2-ee11a1201e9a"
      }, directory)
    ).rejects.toThrow("Settlement already exists");
  });

  it("blocks concurrent duplicate preparation", async () => {
    const record = fixture();

    const results = await Promise.allSettled([
      savePreparedSettlement(record, directory),
      savePreparedSettlement(record, directory)
    ]);

    expect(
      results.filter(r => r.status === "fulfilled")
    ).toHaveLength(1);

    expect(
      results.filter(r => r.status === "rejected")
    ).toHaveLength(1);
  });

  it("rejects forged settlement identities", async () => {
    await expect(
      savePreparedSettlement({
        ...fixture(),
        id: "b".repeat(64)
      }, directory)
    ).rejects.toThrow("Settlement identity mismatch");
  });

  it("rejects zero-value payments", () => {
    expect(
      settlementSchema.safeParse({
        ...fixture(),
        amountWei: "0"
      }).success
    ).toBe(false);
  });

  it("rejects negative payments", () => {
    expect(
      settlementSchema.safeParse({
        ...fixture(),
        amountWei: "-100"
      }).success
    ).toBe(false);
  });

  it("rejects unsupported networks", () => {
    expect(
      settlementSchema.safeParse({
        ...fixture(),
        chainId: 1
      }).success
    ).toBe(false);
  });

  it("requires a hash for submitted transactions", () => {
    expect(
      settlementSchema.safeParse({
        ...fixture(),
        status: "submitted"
      }).success
    ).toBe(false);
  });

  it("requires a hash for confirmed transactions", () => {
    expect(
      settlementSchema.safeParse({
        ...fixture(),
        status: "confirmed"
      }).success
    ).toBe(false);
  });

  it("rejects hashes on prepared settlements", () => {
    expect(
      settlementSchema.safeParse({
        ...fixture(),
        transactionHash: "0x" + "a".repeat(64)
      }).success
    ).toBe(false);
  });

  it("lists persisted settlements", async () => {
    await savePreparedSettlement(fixture(), directory);

    expect(
      await listSettlements(directory)
    ).toHaveLength(1);
  });

  it("rejects unsafe settlement paths", async () => {
    await expect(
      getSettlement("../package", directory)
    ).rejects.toThrow("Invalid settlement ID");
  });
});
