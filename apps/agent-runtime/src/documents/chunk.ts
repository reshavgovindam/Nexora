import { DOCUMENT_LIMITS } from "./limits.js";
import type { StoredDocument } from "./store.js";

export interface DocumentChunk {
  id: string;
  documentId: string;
  filename: string;
  reference: string;
  text: string;
  index: number;
}

export function chunkDocument(
  document: StoredDocument
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];

  const size = DOCUMENT_LIMITS.chunkCharacters;
  const overlap = DOCUMENT_LIMITS.chunkOverlap;

  for (const section of document.sections) {
    const text = section.text.trim();

    let start = 0;

    while (start < text.length) {
      let end = Math.min(
        start + size,
        text.length
      );

      if (end < text.length) {
        const boundary = text.lastIndexOf(" ", end);

        if (boundary > start + size / 2) {
          end = boundary;
        }
      }

      const content = text.slice(start, end).trim();

      if (content) {
        const index = chunks.length;

        chunks.push({
          id: `${document.id}:${index}`,
          documentId: document.id,
          filename: document.filename,
          reference: section.reference,
          text: content,
          index
        });
      }

      if (end >= text.length) break;

      start = Math.max(start + 1, end - overlap);
    }
  }

  return chunks;
}
