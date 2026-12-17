import { getDocument } from
  "pdfjs-dist/legacy/build/pdf.mjs";

import { DOCUMENT_LIMITS } from "./limits.js";
import type { DocumentSection } from "./schema.js";

export async function extractPdf(
  bytes: Uint8Array
): Promise<DocumentSection[]> {
  const loadingTask = getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: false,
    stopAtErrors: true
  });

  try {
    const pdf = await loadingTask.promise;

    if (pdf.numPages > DOCUMENT_LIMITS.maxPdfPages) {
      throw new Error("PDF page limit exceeded");
    }

    const sections: DocumentSection[] = [];
    let characters = 0;

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);

      try {
        const content = await page.getTextContent();
        const parts: string[] = [];

        for (const item of content.items) {
          if ("str" in item) {
            const part =
              item.str + (item.hasEOL ? "\n" : " ");

            characters += part.length;

            if (
              characters >
              DOCUMENT_LIMITS.maxExtractedCharacters
            ) {
              throw new Error(
                "PDF extraction limit exceeded"
              );
            }

            parts.push(part);
          }
        }

        const text = parts.join("").trim();

        if (text) {
          sections.push({
            reference: `Page ${i}`,
            text
          });
        }
      } finally {
        page.cleanup();
      }
    }

    if (!sections.length) {
      throw new Error(
        "No extractable PDF text. OCR is not supported."
      );
    }

    return sections;
  } finally {
    await loadingTask.destroy();
  }
}
