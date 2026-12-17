import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { extractDocument } from "../src/documents/extract.js";
import { chunkDocument } from "../src/documents/chunk.js";
import {
  tokenize,
  retrieveDocuments,
  buildEvidence
} from "../src/documents/retrieve.js";
import { DOCUMENT_LIMITS } from "../src/documents/limits.js";

const sessionId = randomUUID();

async function document(
  text: string,
  filename = "research.txt"
) {
  return {
    ...await extractDocument(
      filename, Buffer.from(text)
    ),
    id: randomUUID(),
    sessionId,
    createdAt: new Date().toISOString()
  };
}

describe("Document chunking", () => {
  it("preserves source references", async () => {
    const doc = await document("Nexora research");

    const chunks = chunkDocument(doc);

    expect(chunks[0].reference).toBe("Lines 1-1");
    expect(chunks[0].documentId).toBe(doc.id);
    expect(chunks[0].filename).toBe(doc.filename);
  });

  it("splits long text into bounded chunks", async () => {
    const doc = await document("research ".repeat(500));
    const chunks = chunkDocument(doc);

    expect(chunks.length).toBeGreaterThan(1);

    expect(chunks.every(
      c => c.text.length <= DOCUMENT_LIMITS.chunkCharacters
    )).toBe(true);
  });

  it("preserves overlapping text", async () => {
    const doc = await document("a".repeat(3000));
    const chunks = chunkDocument(doc);

    expect(chunks[0].text.slice(-200))
      .toBe(chunks[1].text.slice(0, 200));
  });

  it("generates unique chunk identifiers", async () => {
    const doc = await document("research ".repeat(500));
    const chunks = chunkDocument(doc);

    expect(new Set(chunks.map(c => c.id)).size)
      .toBe(chunks.length);
  });
});

describe("Document retrieval", () => {
  it("normalizes tokens", () => {
    expect(tokenize("The SOLAR energy!"))
      .toEqual(["solar", "energy"]);
  });

  it("supports Unicode text", () => {
    expect(tokenize("ऊर्जा café"))
      .toContain("café");
  });

  it("ranks relevant documents first", async () => {
    const solar = await document(
      "Solar energy generation increased.",
      "solar.txt"
    );

    const unrelated = await document(
      "Football teams compete.",
      "sports.txt"
    );

    const result = retrieveDocuments(
      [unrelated, solar], "solar energy"
    );

    expect(result[0].documentId).toBe(solar.id);
    expect(result).toHaveLength(1);
  });

  it("returns no evidence for unrelated queries", async () => {
    const doc = await document("Solar generation");

    expect(
      retrieveDocuments([doc], "football")
    ).toEqual([]);
  });

  it("rejects empty queries", () => {
    expect(() => retrieveDocuments([], " "))
      .toThrow("Invalid document query");
  });

  it("handles an empty document collection", () => {
    expect(retrieveDocuments([], "research"))
      .toEqual([]);
  });

  it("rejects mixed sessions", async () => {
    const first = await document("Solar energy");
    const second = {
      ...await document("Solar research"),
      sessionId: randomUUID()
    };

    expect(() =>
      retrieveDocuments([first, second], "solar")
    ).toThrow("Mixed document sessions");
  });

  it("enforces retrieval limits", async () => {
    const doc = await document(
      Array(200).fill("solar energy").join("\n")
    );

    expect(
      retrieveDocuments([doc], "solar").length
    ).toBeLessThanOrEqual(5);
  });

  it("builds evidence with citations", async () => {
    const doc = await document("Solar generation");

    const evidence = buildEvidence(
      retrieveDocuments([doc], "solar")
    );

    expect(evidence.sources[0].citation).toBe("S1");
    expect(evidence.sources[0].reference)
      .toBe("Lines 1-1");
    expect(JSON.parse(evidence.context))
      .toEqual(evidence.sources);
  });

  it("enforces the evidence context budget", async () => {
    const doc = await document(
      "solar energy ".repeat(1000)
    );

    const evidence = buildEvidence(
      retrieveDocuments([doc], "solar")
    );

    expect(evidence.context.length)
      .toBeLessThanOrEqual(
        DOCUMENT_LIMITS.maxContextCharacters
      );
  });
});
