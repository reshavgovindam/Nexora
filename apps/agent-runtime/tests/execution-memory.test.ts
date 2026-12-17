import {
  describe, it, expect,
  beforeEach, afterEach
} from "vitest";

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  rememberExecution
} from "../src/memory/execution.js";

import {
  readMemory,
  hasConfirmedPurchase
} from "../src/memory/store.js";

import type {
  MemoryRecord
} from "../src/memory/types.js";

describe("Execution memory", () => {
  let directory: string;
  let file: string;

  const record: MemoryRecord = {
    id: "settlement-test",
    agentId: "1",
    agentName: "Atlas",
    blockNumber: "27",
    timestamp: new Date().toISOString(),
    type: "execution",
    outcome: "confirmed",
    serviceId: "echo-research-data",
    recipientId: "3",
    amountWei: "10000000000000000",
    transactionHash: `0x${"a".repeat(64)}`,
    description: "Purchased research dataset"
  };

  beforeEach(async () => {
    directory = await mkdtemp(
      join(tmpdir(), "nexora-memory-")
    );

    file = join(directory, "memory.jsonl");
  });

  afterEach(async () => {
    await rm(directory, {
      recursive: true,
      force: true
    });
  });

  it("persists confirmed execution", async () => {
    await rememberExecution(record, file);

    expect(await readMemory(file))
      .toHaveLength(1);
  });

  it("prevents sequential duplicate memories", async () => {
    await rememberExecution(record, file);
    await rememberExecution(record, file);

    expect(await readMemory(file))
      .toHaveLength(1);
  });

  it("recognizes completed purchases", async () => {
    await rememberExecution(record, file);

    expect(await hasConfirmedPurchase(
      1n, "echo-research-data", file
    )).toBe(true);
  });

  it("rejects unconfirmed execution", async () => {
    await expect(
      rememberExecution({
        ...record,
        outcome: "proposed"
      }, file)
    ).rejects.toThrow("Invalid execution memory");
  });

  it("rejects missing transaction hashes", async () => {
    await expect(
      rememberExecution({
        ...record,
        transactionHash: undefined
      }, file)
    ).rejects.toThrow("Invalid execution memory");
  });

  it("rejects inconsistent payment amounts", async () => {
    await rememberExecution(record, file);

    await expect(
      rememberExecution({
        ...record,
        amountWei: "20000000000000000"
      }, file)
    ).rejects.toThrow("Execution memory mismatch");
  });
});
