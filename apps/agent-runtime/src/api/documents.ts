import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";

import { DocumentStore } from "../documents/store.js";
import type { StoredDocument } from "../documents/store.js";
import { extractIsolated } from "../documents/isolated.js";
import { analyzeDocuments } from "../documents/analyze.js";
import { DOCUMENT_LIMITS } from "../documents/limits.js";

const store = new DocumentStore();

const MAX_UPLOAD_BODY =
  Math.ceil(DOCUMENT_LIMITS.maxFileBytes / 3) * 4 + 4096;

const MAX_JSON_BODY = 16384;

let active = false;

class DocumentRequestError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}

const sessionSchema = z.object({
  sessionId: z.uuid()
}).strict();

const uploadSchema = sessionSchema.extend({
  filename: z.string().min(1).max(180),
  content: z.string().min(1).max(MAX_UPLOAD_BODY)
}).strict();

const analysisSchema = sessionSchema.extend({
  documentIds: z.array(z.uuid())
    .min(1)
    .max(DOCUMENT_LIMITS.maxDocumentsPerSession),
  question: z.string().trim().min(1).max(2000)
}).strict();

const deleteSchema = sessionSchema.extend({
  documentId: z.uuid()
}).strict();

function metadata(doc: StoredDocument) {
  return {
    id: doc.id,
    filename: doc.filename,
    type: doc.type,
    sizeBytes: doc.sizeBytes,
    characterCount: doc.characterCount,
    sha256: doc.sha256,
    createdAt: doc.createdAt
  };
}

async function readBody(
  req: IncomingMessage,
  limit: number
): Promise<unknown> {
  if (
    req.headers["content-type"]
      ?.split(";")[0].trim() !== "application/json"
  ) {
    throw new DocumentRequestError("JSON required", 415);
  }

  const declared = Number(
    req.headers["content-length"] ?? 0
  );

  if (declared > limit) {
    req.resume();
    throw new DocumentRequestError(
      "Request too large", 413
    );
  }

  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of req.iterator({
    destroyOnReturn: false
  })) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;

    if (size > limit) {
      req.resume();
      throw new DocumentRequestError(
        "Request too large", 413
      );
    }

    chunks.push(bytes);
  }

  try {
    return JSON.parse(
      Buffer.concat(chunks).toString("utf8")
    );
  } catch {
    throw new DocumentRequestError("Invalid JSON");
  }
}

export async function handleDocumentRequest(
  req: IncomingMessage,
  parts: string[],
  res?: ServerResponse
) {
  if (parts[0] !== "documents") return null;

  if (req.method !== "POST") {
    req.resume();
    return {
      status: 405,
      body: { error: "Method not allowed" }
    };
  }

  const action = parts[1];

  if (
    parts.length !== 2 ||
    !["upload", "list", "analyze", "delete"].includes(action)
  ) {
    req.resume();
    return {
      status: 404,
      body: { error: "Unknown document operation" }
    };
  }

  if (active) {
    req.resume();
    return {
      status: 429,
      body: { error: "Document engine is busy" }
    };
  }

  active = true;

  const controller = new AbortController();
  const signal = controller.signal;

  function disconnect() {
    controller.abort();
  }

  req.once("aborted", disconnect);
  res?.once("close", disconnect);

  const bodyTimer = setTimeout(() => {
    controller.abort();
    req.destroy();
  }, 15000);

  try {
    if (req.aborted || res?.destroyed) disconnect();
    signal.throwIfAborted();
    const input = await readBody(
      req,
      action === "upload"
        ? MAX_UPLOAD_BODY
        : MAX_JSON_BODY
    );

    clearTimeout(bodyTimer);
    signal.throwIfAborted();

    if (action === "upload") {
      const data = uploadSchema.parse(input);

      const bytes = Buffer.from(
        data.content, "base64"
      );

      if (
        bytes.length === 0 ||
        bytes.toString("base64") !== data.content
      ) {
        throw new DocumentRequestError(
          "Invalid file encoding"
        );
      }

      if (
        bytes.length > DOCUMENT_LIMITS.maxFileBytes
      ) {
        throw new DocumentRequestError(
          "File exceeds 10 MB", 413
        );
      }

      let extracted;

      try {
        extracted = await extractIsolated(
          data.filename, bytes, signal
        );
      } catch {
        throw new DocumentRequestError(
          "Unsupported, invalid or unreadable document"
        );
      }

      signal.throwIfAborted();

      const document = await store.save(
        data.sessionId, extracted
      );

      return {
        status: 200,
        body: {
          document: metadata(document),
          settlement: false
        }
      };
    }

    if (action === "list") {
      const data = sessionSchema.parse(input);

      return {
        status: 200,
        body: {
          documents: (
            await store.list(data.sessionId)
          ).map(metadata)
        }
      };
    }

    if (action === "analyze") {
      const data = analysisSchema.parse(input);

      const documents = await Promise.all(
        [...new Set(data.documentIds)].map(
          id => store.get(data.sessionId, id)
        )
      );

      return {
        status: 200,
        body: await analyzeDocuments(
          documents, data.question, signal
        )
      };
    }

    const data = deleteSchema.parse(input);

    signal.throwIfAborted();

    await store.delete(
      data.sessionId, data.documentId
    );

    return {
      status: 200,
      body: { deleted: true }
    };

  } catch (error) {
    if (signal.aborted) {
      return {
        status: 408,
        body: { error: "Document request cancelled or timed out" }
      };
    }

    if (
      error instanceof Error &&
      error.message === "Document storage quota exceeded"
    ) {
      return {
        status: 507,
        body: { error: error.message }
      };
    }

    if (error instanceof DocumentRequestError) {
      return {
        status: error.status,
        body: { error: error.message }
      };
    }

    if (error instanceof z.ZodError) {
      return {
        status: 400,
        body: { error: "Invalid document request" }
      };
    }

    if (
      (error as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return {
        status: 404,
        body: { error: "Document not found" }
      };
    }

    if (
      error instanceof Error &&
      error.message === "Session document limit exceeded"
    ) {
      return {
        status: 409,
        body: { error: error.message }
      };
    }

    return {
      status: 500,
      body: { error: "Document operation failed" }
    };

  } finally {
    clearTimeout(bodyTimer);
    req.removeListener("aborted", disconnect);
    res?.removeListener("close", disconnect);
    active = false;
  }
}
