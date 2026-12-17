import {
  describe, it, expect, beforeEach, afterEach
} from "vitest";

import {
  mkdtemp, rm, readFile
} from "node:fs/promises";

import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  acquireExecutionLock
} from "../src/settlement/lock.js";

describe("Nexora execution lock", () => {
  let directory: string;

  const id = "a".repeat(64);

  beforeEach(async () => {
    directory = await mkdtemp(
      join(tmpdir(), "nexora-lock-")
    );
  });

  afterEach(async () => {
    await rm(directory, {
      recursive: true,
      force: true
    });
  });

  it("creates a persistent lock", async () => {
    const path = await acquireExecutionLock(
      id, directory
    );

    const record = JSON.parse(
      await readFile(path, "utf8")
    );

    expect(record.settlementId).toBe(id);
  });

  it("rejects repeated execution", async () => {
    await acquireExecutionLock(id, directory);

    await expect(
      acquireExecutionLock(id, directory)
    ).rejects.toThrow("Recovery required");
  });

  it("allows only one concurrent attempt", async () => {
    const results = await Promise.allSettled([
      acquireExecutionLock(id, directory),
      acquireExecutionLock(id, directory),
      acquireExecutionLock(id, directory)
    ]);

    expect(results.filter(
      result => result.status === "fulfilled"
    )).toHaveLength(1);

    expect(results.filter(
      result => result.status === "rejected"
    )).toHaveLength(2);
  });

  it("rejects invalid identifiers", async () => {
    await expect(
      acquireExecutionLock("../invalid", directory)
    ).rejects.toThrow("Invalid settlement ID");
  });

  it("allows independent settlements", async () => {
    await acquireExecutionLock(id, directory);

    await expect(
      acquireExecutionLock(
        "b".repeat(64), directory
      )
    ).resolves.toBeDefined();
  });
});
