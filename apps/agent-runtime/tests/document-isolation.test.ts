import { describe, it, expect } from "vitest";
import { extractIsolated } from "../src/documents/isolated.js";

describe("Isolated document extraction", () => {
  it("extracts text in a worker", async () => {
    const doc = await extractIsolated(
      "research.txt",
      Buffer.from("Nexora document intelligence")
    );

    expect(doc.sections[0].text)
      .toBe("Nexora document intelligence");
  }, 25000);

  it("extracts CSV in a worker", async () => {
    const doc = await extractIsolated(
      "data.csv",
      Buffer.from("region,capacity\nNorth,120")
    );

    expect(doc.sections).toHaveLength(1);
  }, 25000);

  it("rejects unsupported documents", async () => {
    await expect(
      extractIsolated("program.exe", Buffer.from("test"))
    ).rejects.toThrow();
  });

  it("rejects malformed PDF content", async () => {
    await expect(
      extractIsolated("broken.pdf", Buffer.from("%PDF-1.4\nbroken"))
    ).rejects.toThrow();
  }, 25000);
});
