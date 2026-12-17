import type { DocumentType } from "./limits.js";

export interface DocumentSection {
  reference: string;
  text: string;
}

export interface ExtractedDocument {
  filename: string;
  type: DocumentType;
  sha256: string;
  sizeBytes: number;
  characterCount: number;
  sections: DocumentSection[];
}
