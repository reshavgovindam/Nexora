import {
  mkdir,
  writeFile,
  readFile,
  readdir
} from "node:fs/promises";

import { resolve } from "node:path";
import { z } from "zod";

import {
  taskSchema,
  type Task
} from "./schema.js";

const TASK_DIRECTORY = resolve("data", "tasks");

export async function saveTask(
  task: Task,
  directory = TASK_DIRECTORY
): Promise<void> {
  const validated = taskSchema.parse(task);

  await mkdir(directory, {
    recursive: true
  });

  await writeFile(
    resolve(directory, `${validated.id}.json`),
    JSON.stringify(validated, null, 2),
    { encoding: "utf8", flag: "wx" }
  );
}

export async function getTask(
  id: string,
  directory = TASK_DIRECTORY
): Promise<Task> {
  z.string().uuid().parse(id);

  const content = await readFile(
    resolve(directory, `${id}.json`),
    "utf8"
  );

  return taskSchema.parse(
    JSON.parse(content)
  );
}

export async function listTasks(
  directory = TASK_DIRECTORY
): Promise<Task[]> {
  await mkdir(directory, {
    recursive: true
  });

  const files = await readdir(directory);

  const tasks = await Promise.all(
    files
      .filter(file => file.endsWith(".json"))
      .map(file =>
        getTask(file.slice(0, -5), directory)
      )
  );

  return tasks.sort(
    (a, b) =>
      b.createdAt.localeCompare(a.createdAt)
  );
}
