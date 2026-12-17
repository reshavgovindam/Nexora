import {
  describe, it, expect,
  beforeEach, afterEach
} from "vitest";

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

import {
  saveTask,
  getTask
} from "../src/tasks/store.js";

import {
  completeTask
} from "../src/tasks/complete.js";

import type { Task } from "../src/tasks/schema.js";

describe("Task completion", () => {
  let directory: string;
  let task: Task;

  const payment = 10000000000000000n;

  beforeEach(async () => {
    directory = await mkdtemp(
      join(tmpdir(), "nexora-completion-")
    );

    const now = new Date().toISOString();

    task = {
      id: randomUUID(),
      agentId: "1",
      objective: "Generate a structured research report",
      budgetWei: "50000000000000000",
      spentWei: "0",
      status: "pending",
      createdAt: now,
      updatedAt: now
    };

    await saveTask(task, directory);
  });

  afterEach(async () => {
    await rm(directory, {
      recursive: true,
      force: true
    });
  });

  it("completes a pending task", async () => {
    const result = await completeTask(
      task.id, payment, directory
    );

    expect(result.status).toBe("completed");
  });

  it("persists confirmed spending", async () => {
    await completeTask(
      task.id, payment, directory
    );

    const saved = await getTask(
      task.id, directory
    );

    expect(saved.spentWei).toBe(
      payment.toString()
    );
  });

  it("does not double count repeated completion", async () => {
    const first = await completeTask(
      task.id, payment, directory
    );

    const second = await completeTask(
      task.id, payment, directory
    );

    expect(second).toEqual(first);
  });

  it("rejects spending above budget", async () => {
    await expect(
      completeTask(
        task.id, 60000000000000000n, directory
      )
    ).rejects.toThrow("Task budget exceeded");
  });

  it("rejects zero spending", async () => {
    await expect(
      completeTask(task.id, 0n, directory)
    ).rejects.toThrow("Invalid confirmed spending");
  });

  it("rejects negative spending", async () => {
    await expect(
      completeTask(task.id, -1n, directory)
    ).rejects.toThrow("Invalid confirmed spending");
  });

  it("rejects changed spending after completion", async () => {
    await completeTask(
      task.id, payment, directory
    );

    await expect(
      completeTask(
        task.id, payment * 2n, directory
      )
    ).rejects.toThrow("Completed task spending mismatch");
  });

  it("preserves the original task objective", async () => {
    const result = await completeTask(
      task.id, payment, directory
    );

    expect(result.objective).toBe(task.objective);
    expect(result.budgetWei).toBe(task.budgetWei);
    expect(result.createdAt).toBe(task.createdAt);
  });
});
