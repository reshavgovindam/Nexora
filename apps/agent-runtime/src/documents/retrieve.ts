import { DOCUMENT_LIMITS } from "./limits.js";
import {
  chunkDocument,
  type DocumentChunk
} from "./chunk.js";
import type { StoredDocument } from "./store.js";

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was",
  "were", "of", "to", "in", "on", "for",
  "and", "or", "with", "what", "which",
  "how", "can", "you", "me", "please",
  "does", "do", "did", "this", "that"
]);

export function tokenize(text: string): string[] {
  return (
    text.normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  ).filter(
    token => !STOP_WORDS.has(token)
  );
}

export interface RetrievedChunk
  extends DocumentChunk {
  score: number;
}

export function retrieveDocuments(
  documents: StoredDocument[],
  query: string
): RetrievedChunk[] {
  if (!query.trim() || query.length > 2000) {
    throw new Error("Invalid document query");
  }

  if (
    documents.length >
    DOCUMENT_LIMITS.maxDocumentsPerSession
  ) {
    throw new Error("Too many documents");
  }

  if (
    new Set(documents.map(d => d.sessionId)).size > 1
  ) {
    throw new Error("Mixed document sessions");
  }

  const chunks = documents.flatMap(chunkDocument);

  const terms = [...new Set(tokenize(query))];

  if (!chunks.length || !terms.length) {
    return [];
  }

  const indexed = chunks.map(chunk => {
    const tokens = tokenize(chunk.text);
    const frequencies = new Map<string, number>();

    for (const token of tokens) {
      frequencies.set(
        token,
        (frequencies.get(token) ?? 0) + 1
      );
    }

    return {
      chunk,
      length: tokens.length,
      frequencies
    };
  });

  const averageLength = Math.max(
    1,
    indexed.reduce(
      (sum, item) => sum + item.length, 0
    ) / indexed.length
  );

  const documentFrequency = new Map<string, number>();

  for (const term of terms) {
    documentFrequency.set(
      term,
      indexed.filter(
        item => item.frequencies.has(term)
      ).length
    );
  }

  const k1 = 1.5;
  const b = 0.75;

  const ranked = indexed.map(item => {
    let score = 0;

    for (const term of terms) {
      const tf = item.frequencies.get(term) ?? 0;

      if (!tf) continue;

      const df = documentFrequency.get(term) ?? 0;

      const idf = Math.log(
        1 + (indexed.length - df + 0.5) /
          (df + 0.5)
      );

      score += idf *
        (tf * (k1 + 1)) /
        (
          tf + k1 *
          (1 - b + b * item.length / averageLength)
        );
    }

    return {
      ...item.chunk,
      score
    };
  });

  return ranked
    .filter(item => item.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.id.localeCompare(b.id)
    )
    .slice(0, DOCUMENT_LIMITS.maxRetrievedChunks);
}

export function buildEvidence(
  chunks: RetrievedChunk[]
) {
  const sources: {
    citation: string;
    documentId: string;
    filename: string;
    reference: string;
    text: string;
  }[] = [];

  for (const chunk of chunks.slice(
    0, DOCUMENT_LIMITS.maxRetrievedChunks
  )) {
    const source = {
      citation: `S${sources.length + 1}`,
      documentId: chunk.documentId,
      filename: chunk.filename,
      reference: chunk.reference,
      text: chunk.text
    };

    const candidate = JSON.stringify([
      ...sources, source
    ]);

    if (
      candidate.length >
      DOCUMENT_LIMITS.maxContextCharacters
    ) {
      continue;
    }

    sources.push(source);
  }

  return {
    context: JSON.stringify(sources),
    sources
  };
}
