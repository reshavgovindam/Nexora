import { parse } from "csv-parse/sync";
import { DOCUMENT_LIMITS } from "./limits.js";
import type { DocumentSection } from "./schema.js";

export function extractCsv(
  bytes: Uint8Array
): DocumentSection[] {
  const text = new TextDecoder("utf-8", {
    fatal: true
  }).decode(bytes);

  if (
    text.length >
    DOCUMENT_LIMITS.maxExtractedCharacters
  ) {
    throw new Error("CSV exceeds extraction limit");
  }

  const records = parse(text, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: false,
    max_record_size: 25000,
    to: DOCUMENT_LIMITS.maxCsvRows + 2
  }) as string[][];

  if (records.length < 2) {
    throw new Error("CSV requires headers and data");
  }

  const [headers, ...rows] = records;

  if (rows.length > DOCUMENT_LIMITS.maxCsvRows) {
    throw new Error("CSV row limit exceeded");
  }

  if (
    headers.length >
    DOCUMENT_LIMITS.maxCsvColumns
  ) {
    throw new Error("CSV column limit exceeded");
  }

  const names = headers.map(h => h.trim());

  if (
    names.some(h => !h) ||
    new Set(names).size !== names.length
  ) {
    throw new Error("Invalid or duplicate CSV headers");
  }

  const sections: DocumentSection[] = [];
  let characters = 0;

  for (let i = 0; i < rows.length; i++) {
    const content = JSON.stringify(
      Object.fromEntries(
        names.map((name, j) => [name, rows[i][j]])
      )
    );

    characters += content.length;

    if (
      characters >
      DOCUMENT_LIMITS.maxExtractedCharacters
    ) {
      throw new Error("CSV extraction limit exceeded");
    }

    sections.push({
      reference: `Data record ${i + 1}`,
      text: content
    });
  }

  return sections;
}
