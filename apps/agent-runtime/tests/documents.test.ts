import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { validateDocument } from "../src/documents/validate.js";
import { extractDocument } from "../src/documents/extract.js";
import { DOCUMENT_LIMITS } from "../src/documents/limits.js";

function makePdf(): Buffer {
  const stream =
    "BT /F1 12 Tf 50 700 Td (Nexora document intelligence) Tj ET";

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xref = Buffer.byteLength(pdf);

  pdf += `xref\n0 ${offsets.length}\n`;
  pdf += "0000000000 65535 f \n";

  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xref}\n%%EOF\n`;

  return Buffer.from(pdf);
}

describe("Document validation", () => {
  it("accepts valid TXT", () => {
    expect(
      validateDocument("notes.txt", Buffer.from("Hello")).type
    ).toBe("txt");
  });

  it("accepts uppercase extensions", () => {
    expect(
      validateDocument("notes.TXT", Buffer.from("Hello")).type
    ).toBe("txt");
  });

  it("generates the correct SHA-256 fingerprint", () => {
    const bytes = Buffer.from("Nexora");

    expect(validateDocument("notes.txt", bytes).sha256)
      .toBe(createHash("sha256").update(bytes).digest("hex"));
  });

  it.each([
    "../notes.txt",
    "folder/notes.txt",
    "folder\\notes.txt",
    ".hidden.txt",
    " notes.txt",
    "notes.txt "
  ])("rejects unsafe filename %s", filename => {
    expect(() =>
      validateDocument(filename, Buffer.from("Hello"))
    ).toThrow("Invalid document filename");
  });

  it("rejects unsupported formats", () => {
    expect(() =>
      validateDocument("program.exe", Buffer.from("Hello"))
    ).toThrow("Unsupported document format");
  });

  it("rejects empty files", () => {
    expect(() =>
      validateDocument("notes.txt", Buffer.alloc(0))
    ).toThrow("Document is empty");
  });

  it("rejects oversized files", () => {
    expect(() =>
      validateDocument(
        "large.txt",
        Buffer.alloc(DOCUMENT_LIMITS.maxFileBytes + 1)
      )
    ).toThrow("Document exceeds size limit");
  });

  it("rejects invalid UTF-8", () => {
    expect(() =>
      validateDocument("notes.txt", Buffer.from([255, 254]))
    ).toThrow("valid UTF-8");
  });

  it("rejects binary control characters", () => {
    expect(() =>
      validateDocument("notes.txt", Buffer.from([65, 0, 66]))
    ).toThrow("control characters");
  });

  it("rejects whitespace-only text", () => {
    expect(() =>
      validateDocument("notes.txt", Buffer.from("   \n"))
    ).toThrow("no text");
  });

  it("rejects fake PDFs", () => {
    expect(() =>
      validateDocument("fake.pdf", Buffer.from("Hello"))
    ).toThrow("Invalid PDF signature");
  });

  it("rejects PDF content disguised as TXT", () => {
    expect(() =>
      validateDocument("fake.txt", makePdf())
    ).toThrow("Document format mismatch");
  });
});

describe("TXT extraction", () => {
  it("preserves text and line references", async () => {
    const doc = await extractDocument(
      "notes.txt",
      Buffer.from("First line\nSecond line")
    );

    expect(doc.sections[0]).toEqual({
      reference: "Lines 1-2",
      text: "First line\nSecond line"
    });
  });

  it("creates multiple line groups", async () => {
    const text = Array.from(
      { length: 45 },
      (_, i) => `Line ${i + 1}`
    ).join("\n");

    const doc = await extractDocument(
      "notes.txt", Buffer.from(text)
    );

    expect(doc.sections).toHaveLength(3);
    expect(doc.sections[2].reference).toBe("Lines 41-45");
  });

  it("rejects excessive extracted text", async () => {
    await expect(
      extractDocument(
        "large.txt",
        Buffer.from(
          "a".repeat(DOCUMENT_LIMITS.maxExtractedCharacters + 1)
        )
      )
    ).rejects.toThrow("extraction limit");
  });
});

describe("CSV extraction", () => {
  it("preserves headers and data records", async () => {
    const doc = await extractDocument(
      "energy.csv",
      Buffer.from("region,capacity\nNorth,120\nSouth,180")
    );

    expect(doc.sections).toHaveLength(2);
    expect(doc.sections[0].reference).toBe("Data record 1");
    expect(JSON.parse(doc.sections[0].text)).toEqual({
      region: "North",
      capacity: "120"
    });
  });

  it("handles quoted commas", async () => {
    const doc = await extractDocument(
      "notes.csv",
      Buffer.from('name,note\nAtlas,"Research, analysis"')
    );

    expect(JSON.parse(doc.sections[0].text).note)
      .toBe("Research, analysis");
  });

  it("rejects duplicate headers", async () => {
    await expect(
      extractDocument("bad.csv", Buffer.from("a,a\n1,2"))
    ).rejects.toThrow("duplicate CSV headers");
  });

  it("rejects inconsistent columns", async () => {
    await expect(
      extractDocument("bad.csv", Buffer.from("a,b\n1,2,3"))
    ).rejects.toThrow();
  });

  it("rejects header-only CSV", async () => {
    await expect(
      extractDocument("bad.csv", Buffer.from("a,b"))
    ).rejects.toThrow("requires headers and data");
  });

  it("enforces row limits", async () => {
    const csv = "a\n" + "1\n".repeat(
      DOCUMENT_LIMITS.maxCsvRows + 1
    );

    await expect(
      extractDocument("large.csv", Buffer.from(csv))
    ).rejects.toThrow("row limit");
  });

  it("enforces column limits", async () => {
    const headers = Array.from(
      { length: 101 },
      (_, i) => `column${i}`
    ).join(",");

    const row = Array(101).fill("1").join(",");

    await expect(
      extractDocument(
        "wide.csv", Buffer.from(`${headers}\n${row}`)
      )
    ).rejects.toThrow("column limit");
  });
});

describe("PDF extraction", () => {
  it("extracts text from a valid PDF", async () => {
    const doc = await extractDocument(
      "research.pdf", makePdf()
    );

    expect(doc.type).toBe("pdf");
    expect(doc.sections).toHaveLength(1);
    expect(doc.sections[0].reference).toBe("Page 1");
    expect(doc.sections[0].text)
      .toContain("Nexora document intelligence");
  });

  it("rejects malformed PDF content", async () => {
    await expect(
      extractDocument(
        "broken.pdf", Buffer.from("%PDF-1.4\nbroken")
      )
    ).rejects.toThrow();
  });
});
