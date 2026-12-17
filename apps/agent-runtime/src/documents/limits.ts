export const DOCUMENT_LIMITS = Object.freeze({
  maxFileBytes: 10 * 1024 * 1024,
  maxPdfPages: 100,
  maxExtractedCharacters: 250_000,
  maxCsvRows: 10_000,
  maxCsvColumns: 100,
  maxDocumentsPerSession: 5,
  maxStorageBytes: 100 * 1024 * 1024,
  maxStoredDocumentBytes: 4 * 1024 * 1024,
  maxSessions: 100,
  maxFilenameCharacters: 180,
  chunkCharacters: 1200,
  chunkOverlap: 200,
  maxRetrievedChunks: 5,
  maxContextCharacters: 4500
});

export const DOCUMENT_TYPES = [
  "pdf",
  "csv",
  "txt"
] as const;

export type DocumentType =
  typeof DOCUMENT_TYPES[number];
