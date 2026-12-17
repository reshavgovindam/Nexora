import { createHash } from "node:crypto";
import { extname } from "node:path";
import {
  DOCUMENT_LIMITS,
  type DocumentType
} from "./limits.js";

export function validateDocument(
  filename: string,
  bytes: Uint8Array
) {
  if (
    typeof filename !== "string" ||
    !filename.trim() ||
    filename.length >
      DOCUMENT_LIMITS.maxFilenameCharacters ||
    /[\/\\:\x00-\x1f\x7f]/.test(filename) ||
    filename.startsWith(".") ||
    filename !== filename.trim()
  ) {
    throw new Error("Invalid document filename");
  }

  const extension = extname(filename)
    .slice(1)
    .toLowerCase();

  if (
    extension !== "pdf" &&
    extension !== "csv" &&
    extension !== "txt"
  ) {
    throw new Error("Unsupported document format");
  }

  if (!(bytes instanceof Uint8Array)) {
    throw new Error("Invalid document content");
  }

  if (bytes.byteLength === 0) {
    throw new Error("Document is empty");
  }

  if (
    bytes.byteLength >
    DOCUMENT_LIMITS.maxFileBytes
  ) {
    throw new Error("Document exceeds size limit");
  }

  const type: DocumentType = extension;

  const header = Buffer.from(
    bytes.subarray(0, 5)
  ).toString("ascii");

  if (type === "pdf") {
    if (header !== "%PDF-") {
      throw new Error("Invalid PDF signature");
    }
  } else {
    if (header === "%PDF-") {
      throw new Error("Document format mismatch");
    }

    let text: string;

    try {
      text = new TextDecoder("utf-8", {
        fatal: true
      }).decode(bytes);
    } catch {
      throw new Error(
        "Document must contain valid UTF-8 text"
      );
    }

    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)) {
      throw new Error(
        "Unexpected binary or control characters"
      );
    }

    if (!text.trim()) {
      throw new Error("Document contains no text");
    }
  }

  return {
    filename,
    type,
    sizeBytes: bytes.byteLength,
    sha256: createHash("sha256")
      .update(bytes)
      .digest("hex")
  };
}
