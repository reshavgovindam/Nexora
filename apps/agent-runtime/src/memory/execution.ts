import type { MemoryRecord } from "./types.js";

import {
  readMemory,
  saveMemory,
  MEMORY_FILE
} from "./store.js";

export async function rememberExecution(
  record: MemoryRecord,
  file = MEMORY_FILE
) {
  if (
    record.type !== "execution" ||
    record.outcome !== "confirmed" ||
    !record.transactionHash ||
    !record.serviceId ||
    !record.amountWei
  ) {
    throw new Error("Invalid execution memory");
  }

  const records = await readMemory(file);

  const existing = records.find(
    item =>
      item.type === "execution" &&
      item.agentId === record.agentId &&
      item.transactionHash?.toLowerCase() ===
        record.transactionHash?.toLowerCase()
  );

  if (existing) {
    if (
      existing.serviceId !== record.serviceId ||
      existing.amountWei !== record.amountWei ||
      existing.recipientId !== record.recipientId ||
      existing.outcome !== "confirmed"
    ) {
      throw new Error("Execution memory mismatch");
    }

    return existing;
  }

  await saveMemory(record, file);

  return record;
}
