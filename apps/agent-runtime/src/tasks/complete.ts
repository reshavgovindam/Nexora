import {
  writeFile, rename, open
} from "node:fs/promises";

import { resolve } from "node:path";
import { randomUUID } from "node:crypto";

import { getTask } from "./store.js";
import { taskSchema } from "./schema.js";

export async function completeTask(
  taskId: string,
  confirmedSpentWei: bigint,
  directory = resolve("data", "tasks")
) {
  const task = await getTask(taskId, directory);

  if (task.id !== taskId) {
    throw new Error("Task identity mismatch");
  }

  if (confirmedSpentWei <= 0n) {
    throw new Error("Invalid confirmed spending");
  }

  if (confirmedSpentWei > BigInt(task.budgetWei)) {
    throw new Error("Task budget exceeded");
  }

  if (task.status === "completed") {
    if (
      BigInt(task.spentWei) !== confirmedSpentWei
    ) {
      throw new Error("Completed task spending mismatch");
    }

    return task;
  }

  if (task.status !== "pending") {
    throw new Error("Task cannot be completed");
  }

  if (BigInt(task.spentWei) !== 0n) {
    throw new Error("Unexpected existing task spending");
  }

  const updated = taskSchema.parse({
    ...task,
    spentWei: confirmedSpentWei.toString(),
    status: "completed",
    updatedAt: new Date().toISOString()
  });

  const destination = resolve(
    directory, `${taskId}.json`
  );

  const temporary = resolve(
    directory, `${taskId}.${randomUUID()}.tmp`
  );

  await writeFile(
    temporary,
    JSON.stringify(updated, null, 2),
    {
      encoding: "utf8",
      flag: "wx",
      flush: true
    }
  );

  await rename(temporary, destination);

  const folder = await open(directory, "r");

  try {
    await folder.sync();
  } finally {
    await folder.close();
  }

  return updated;
}
