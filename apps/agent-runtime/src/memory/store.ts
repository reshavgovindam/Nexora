import {
  mkdir,
  appendFile,
  readFile
} from "node:fs/promises";

import { dirname, resolve } from "node:path";

import type { MemoryRecord } from "./types.js";

export const MEMORY_FILE = resolve(
  "data",
  "agent-memory.jsonl"
);

export async function saveMemory(
  record: MemoryRecord,
  file = MEMORY_FILE
): Promise<void> {
  await mkdir(dirname(file), {
    recursive: true
  });

  await appendFile(
    file,
    JSON.stringify(record) + "\n",
    "utf8"
  );
}

export async function readMemory(
  file = MEMORY_FILE
): Promise<MemoryRecord[]> {
  let content: string;

  try {
    content = await readFile(file, "utf8");
  } catch (error) {
    if (
      (error as NodeJS.ErrnoException).code
        === "ENOENT"
    ) {
      return [];
    }

    throw error;
  }

  return content
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

export async function getAgentMemory(
  agentId: bigint,
  file = MEMORY_FILE
): Promise<MemoryRecord[]> {
  const records = await readMemory(file);

  return records.filter(
    (record) =>
      record.agentId === agentId.toString()
  );
}

export async function hasConfirmedPurchase(
  agentId: bigint,
  serviceId: string,
  file = MEMORY_FILE
): Promise<boolean> {
  const records = await getAgentMemory(
    agentId,
    file
  );

  return records.some(
    (record) =>
      record.type === "execution" &&
      record.outcome === "confirmed" &&
      record.serviceId === serviceId
  );
}
