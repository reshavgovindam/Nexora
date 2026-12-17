import { validateDocument } from "./validate.js";
import { extractText } from "./text.js";
import { extractCsv } from "./csv.js";
import { extractPdf } from "./pdf.js";
import { DOCUMENT_LIMITS } from "./limits.js";
import type {
  ExtractedDocument
} from "./schema.js";

export async function extractDocument(
  filename: string,
  bytes: Uint8Array
): Promise<ExtractedDocument> {
  const metadata = validateDocument(filename, bytes);

  const sections =
    metadata.type === "pdf"
      ? await extractPdf(bytes)
      : metadata.type === "csv"
        ? extractCsv(bytes)
        : extractText(bytes);

  const characterCount = sections.reduce(
    (sum, section) => sum + section.text.length,
    0
  );

  if (
    !characterCount ||
    characterCount >
      DOCUMENT_LIMITS.maxExtractedCharacters
  ) {
    throw new Error("Invalid extracted content size");
  }

  return {
    ...metadata,
    characterCount,
    sections
  };
}
