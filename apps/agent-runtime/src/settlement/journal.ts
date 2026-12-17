import {
  mkdir,
  writeFile,
  readFile,
  readdir
} from "node:fs/promises";

import { resolve } from "node:path";
import { createHash } from "node:crypto";

import {
  settlementSchema,
  type SettlementRecord
} from "./schema.js";

const DIRECTORY = resolve("data", "settlements");

export function settlementId(
  chainId: number,
  vaultAddress: string,
  taskId: string,
  serviceId: string
) {
  return createHash("sha256")
    .update(JSON.stringify([
      chainId,
      vaultAddress.toLowerCase(),
      taskId,
      serviceId
    ]))
    .digest("hex");
}

export async function savePreparedSettlement(
  record: SettlementRecord,
  directory = DIRECTORY
) {
  const validated = settlementSchema.parse(record);

  if (validated.status !== "prepared") {
    throw new Error("Expected prepared settlement");
  }

  const expectedId = settlementId(
    validated.chainId,
    validated.vaultAddress,
    validated.taskId,
    validated.serviceId
  );

  if (validated.id !== expectedId) {
    throw new Error("Settlement identity mismatch");
  }

  await mkdir(directory, { recursive: true });

  try {
    await writeFile(
      resolve(directory, `${validated.id}.json`),
      JSON.stringify(validated, null, 2),
      { encoding: "utf8", flag: "wx", flush: true }
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error(
        "Settlement already exists. Recovery required."
      );
    }

    throw error;
  }

  return validated;
}

export async function getSettlement(
  id: string,
  directory = DIRECTORY
) {
  if (!/^[a-f0-9]{64}$/.test(id)) {
    throw new Error("Invalid settlement ID");
  }

  const raw = await readFile(
    resolve(directory, `${id}.json`),
    "utf8"
  );

  const record = settlementSchema.parse(JSON.parse(raw));

  if (
    record.id !== id ||
    record.id !== settlementId(
      record.chainId,
      record.vaultAddress,
      record.taskId,
      record.serviceId
    )
  ) {
    throw new Error("Settlement identity mismatch");
  }

  return record;
}

export async function listSettlements(
  directory = DIRECTORY
) {
  await mkdir(directory, { recursive: true });

  const files = await readdir(directory);

  return Promise.all(
    files
      .filter(file => file.endsWith(".json"))
      .map(file => getSettlement(
        file.slice(0, -5),
        directory
      ))
  );
}
