import { parentPort, workerData } from "node:worker_threads";
import { register } from "tsx/esm/api";

register();

try {
  const { extractDocument } = await import("./extract.ts");

  const document = await extractDocument(
    workerData.filename,
    new Uint8Array(workerData.bytes)
  );

  parentPort.postMessage({
    ok: true,
    document
  });
} catch (error) {
  parentPort.postMessage({
    ok: false,
    error: error instanceof Error
      ? error.message
      : "Unknown extraction error"
  });
}
