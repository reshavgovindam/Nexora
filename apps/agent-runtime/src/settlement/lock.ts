import { mkdir, open } from "node:fs/promises";
import { resolve } from "node:path";

const DIRECTORY = resolve("data", "execution-locks");

export async function acquireExecutionLock(
  settlementId: string,
  directory = DIRECTORY
) {
  if (!/^[a-f0-9]{64}$/.test(settlementId)) {
    throw new Error("Invalid settlement ID");
  }

  await mkdir(directory, { recursive: true });

  const path = resolve(
    directory,
    `${settlementId}.lock`
  );

  try {
    const file = await open(path, "wx", 0o600);

    try {
      await file.writeFile(JSON.stringify({
        settlementId,
        pid: process.pid,
        acquiredAt: new Date().toISOString()
      }, null, 2));

      await file.sync();
    } finally {
      await file.close();
    }

    const folder = await open(directory, "r");

    try {
      await folder.sync();
    } finally {
      await folder.close();
    }

    return path;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error(
        "Execution already attempted. Recovery required."
      );
    }

    throw error;
  }
}
