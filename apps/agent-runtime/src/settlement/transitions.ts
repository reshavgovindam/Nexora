import {
  writeFile, rename, open
} from "node:fs/promises";

import { resolve } from "node:path";
import { randomUUID } from "node:crypto";

import { getSettlement } from "./journal.js";
import { settlementSchema } from "./schema.js";
import type { Hash } from "viem";

export async function transitionSettlement(
  id: string,
  status: "submitted" | "confirmed" | "reverted",
  transactionHash: Hash,
  directory = resolve("data", "settlements")
) {
  const current = await getSettlement(
    id, directory
  );

  const valid =
    (current.status === "prepared" &&
      status === "submitted") ||
    (current.status === "submitted" &&
      (status === "confirmed" ||
       status === "reverted"));

  if (!valid) {
    throw new Error("Invalid settlement transition");
  }

  if (
    current.transactionHash &&
    current.transactionHash.toLowerCase() !==
    transactionHash.toLowerCase()
  ) {
    throw new Error("Transaction hash mismatch");
  }

  const updated = settlementSchema.parse({
    ...current,
    status,
    transactionHash,
    updatedAt: new Date().toISOString()
  });

  const destination = resolve(
    directory, `${id}.json`
  );

  const temporary = resolve(
    directory, `${id}.${randomUUID()}.tmp`
  );

  await writeFile(
    temporary,
    JSON.stringify(updated, null, 2),
    {
      encoding: "utf8",
      flag: "wx",
      flush: true,
      mode: 0o600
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
