import { Worker } from "node:worker_threads";
import { validateDocument } from "./validate.js";
import type { ExtractedDocument } from "./schema.js";

export async function extractIsolated(
  filename: string,
  bytes: Uint8Array,
  signal?: AbortSignal
): Promise<ExtractedDocument> {
  signal?.throwIfAborted();
  validateDocument(filename, bytes);

  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./parser-worker.mjs", import.meta.url),
      {
        workerData: { filename, bytes },
        execArgv: [],
        resourceLimits: {
          maxOldGenerationSizeMb: 256,
          maxYoungGenerationSizeMb: 32,
          stackSizeMb: 4
        }
      }
    );

    let finished = false;

    function finish(
      error?: Error,
      document?: ExtractedDocument
    ) {
      if (finished) return;
      finished = true;

      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);

      void worker.terminate().then(() => {
        if (error) reject(error);
        else resolve(document!);
      }, reject);
    }

    const timer = setTimeout(() => {
      finish(new Error("Document parsing timed out"));
    }, 20000);

    function cancel() {
      finish(new Error("Document extraction cancelled"));
    }

    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) cancel();

    worker.once("message", result => {
      if (result?.ok === true && result.document) {
        finish(undefined, result.document);
      } else {
        finish(new Error(result?.error ?? "Document extraction failed"));
      }
    });

    worker.once("error", error => {
      finish(
        error instanceof Error
          ? error
          : new Error("Document worker failed")
      );
    });

    worker.once("exit", () => {
      finish(new Error("Document worker exited"));
    });
  });
}
