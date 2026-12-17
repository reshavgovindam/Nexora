import { DOCUMENT_LIMITS } from "./limits.js";
import type { DocumentSection } from "./schema.js";

export function extractText(
  bytes: Uint8Array
): DocumentSection[] {
  const text = new TextDecoder("utf-8", {
    fatal: true
  }).decode(bytes);

  if (
    text.length >
    DOCUMENT_LIMITS.maxExtractedCharacters
  ) {
    throw new Error("Text exceeds extraction limit");
  }

  const lines = text.split(/\r\n|\n|\r/);

  const sections: DocumentSection[] = [];

  for (let i = 0; i < lines.length; i += 20) {
    const group = lines.slice(i, i + 20);
    const content = group.join("\n");

    if (content.trim()) {
      sections.push({
        reference: `Lines ${i + 1}-${i + group.length}`,
        text: content
      });
    }
  }

  return sections;
}
