import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach
} from "vitest";

import {
  mkdtemp,
  rm
} from "node:fs/promises";

import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  saveMemory,
  readMemory,
  getAgentMemory,
  hasConfirmedPurchase
} from "../src/memory/store.js";

import type {
  MemoryRecord
} from "../src/memory/types.js";

let directory: string;
let file: string;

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

function record(
  overrides: Partial<MemoryRecord> = {}
): MemoryRecord {
  return {
    id: "memory-001",
    agentId: "1",
    agentName: "Atlas",
    blockNumber: "26",
    timestamp: new Date().toISOString(),
    type: "decision",
    outcome: "proposed",
    serviceId: "echo-research-data",
    amountWei: "10000000000000000",
    description: "Acquire research data",
    ...overrides
  };
}

describe("Nexora cognitive memory", () => {
  it("starts with empty memory", async () => {
    expect(await readMemory(file)).toEqual([]);
  });

  it("persists a memory record", async () => {
    await saveMemory(record(), file);

    expect(await readMemory(file))
      .toHaveLength(1);
  });

  it("preserves previous records", async () => {
    await saveMemory(record(), file);

    await saveMemory(
      record({ id: "memory-002" }),
      file
    );

    expect(await readMemory(file))
      .toHaveLength(2);
  });

  it("isolates memories by agent", async () => {
    await saveMemory(record(), file);

    await saveMemory(
      record({
        id: "memory-002",
        agentId: "2",
        agentName: "Nova"
      }),
      file
    );

    expect(await getAgentMemory(1n, file))
      .toHaveLength(1);

    expect(await getAgentMemory(2n, file))
      .toHaveLength(1);
  });

  it("does not treat proposals as purchases", async () => {
    await saveMemory(record(), file);

    expect(
      await hasConfirmedPurchase(
        1n,
        "echo-research-data",
        file
      )
    ).toBe(false);
  });

  it("recognizes confirmed purchases", async () => {
    await saveMemory(
      record({
        type: "execution",
        outcome: "confirmed"
      }),
      file
    );

    expect(
      await hasConfirmedPurchase(
        1n,
        "echo-research-data",
        file
      )
    ).toBe(true);
  });

  it("does not confuse different agents' purchases", async () => {
    await saveMemory(
      record({
        type: "execution",
        outcome: "confirmed"
      }),
      file
    );

    expect(
      await hasConfirmedPurchase(
        2n,
        "echo-research-data",
        file
      )
    ).toBe(false);
  });

  it("preserves exact financial amounts", async () => {
    await saveMemory(record(), file);

    const memories = await readMemory(file);

    expect(memories[0].amountWei)
      .toBe("10000000000000000");
  });
});
