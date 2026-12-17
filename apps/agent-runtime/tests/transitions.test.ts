import {
  describe, it, expect,
  beforeEach, afterEach
} from "vitest";

import {
  mkdtemp, rm
} from "node:fs/promises";

import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  settlementId,
  savePreparedSettlement,
  getSettlement
} from "../src/settlement/journal.js";

import {
  transitionSettlement
} from "../src/settlement/transitions.js";

import type {
  SettlementRecord
} from "../src/settlement/schema.js";

describe("Settlement transitions", () => {
  let directory: string;
  let record: SettlementRecord;

  const hash = `0x${"a".repeat(64)}` as const;
  const otherHash = `0x${"b".repeat(64)}` as const;

  beforeEach(async () => {
    directory = await mkdtemp(
      join(tmpdir(), "nexora-transition-")
    );

    const taskId =
      "d8e7c4e5-9852-41e9-93dd-93f21f2c0a81";

    const vaultAddress =
      "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9";

    const serviceId = "echo-research-data";
    const now = new Date().toISOString();

    record = {
      id: settlementId(
        31337, vaultAddress, taskId, serviceId
      ),
      taskId,
      artifactId:
        "e8e352f9-7508-446d-a36b-3849edb79f63",
      serviceId,
      senderId: "1",
      recipientId: "3",
      amountWei: "10000000000000000",
      contentHash: "a".repeat(64),
      chainId: 31337,
      vaultAddress,
      operator:
        "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
      purpose: "test settlement",
      status: "prepared",
      createdAt: now,
      updatedAt: now
    };

    await savePreparedSettlement(
      record, directory
    );
  });

  afterEach(async () => {
    await rm(directory, {
      recursive: true,
      force: true
    });
  });

  it("records submitted transactions", async () => {
    await transitionSettlement(
      record.id, "submitted", hash, directory
    );

    const saved = await getSettlement(
      record.id, directory
    );

    expect(saved.status).toBe("submitted");
    expect(saved.transactionHash).toBe(hash);
  });

  it("confirms submitted transactions", async () => {
    await transitionSettlement(
      record.id, "submitted", hash, directory
    );

    const result = await transitionSettlement(
      record.id, "confirmed", hash, directory
    );

    expect(result.status).toBe("confirmed");
  });

  it("records reverted transactions", async () => {
    await transitionSettlement(
      record.id, "submitted", hash, directory
    );

    const result = await transitionSettlement(
      record.id, "reverted", hash, directory
    );

    expect(result.status).toBe("reverted");
  });

  it("rejects direct confirmation", async () => {
    await expect(
      transitionSettlement(
        record.id, "confirmed", hash, directory
      )
    ).rejects.toThrow("Invalid settlement transition");
  });

  it("rejects changed transaction hashes", async () => {
    await transitionSettlement(
      record.id, "submitted", hash, directory
    );

    await expect(
      transitionSettlement(
        record.id, "confirmed",
        otherHash, directory
      )
    ).rejects.toThrow("Transaction hash mismatch");
  });

  it("rejects repeated submission", async () => {
    await transitionSettlement(
      record.id, "submitted", hash, directory
    );

    await expect(
      transitionSettlement(
        record.id, "submitted", hash, directory
      )
    ).rejects.toThrow("Invalid settlement transition");
  });

  it("protects confirmed settlements", async () => {
    await transitionSettlement(
      record.id, "submitted", hash, directory
    );

    await transitionSettlement(
      record.id, "confirmed", hash, directory
    );

    await expect(
      transitionSettlement(
        record.id, "submitted", hash, directory
      )
    ).rejects.toThrow("Invalid settlement transition");
  });
});
