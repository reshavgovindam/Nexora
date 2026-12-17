import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach
} from "vitest";

import {
  mkdtemp,
  rm,
  readFile,
  writeFile
} from "node:fs/promises";

import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

import { DocumentStore } from "../src/documents/store.js";
import { extractDocument } from "../src/documents/extract.js";

describe("Document storage", () => {
  let root: string;
  let store: DocumentStore;
  let session: string;

  beforeEach(async () => {
    root = await mkdtemp(
      join(tmpdir(), "nexora-documents-")
    );

    store = new DocumentStore(root);
    session = randomUUID();
  });

  afterEach(async () => {
    await rm(root, {
      recursive: true,
      force: true
    });
  });

  async function sample(text = "Nexora research") {
    return extractDocument(
      "research.txt",
      Buffer.from(text)
    );
  }

  it("starts with an empty session", async () => {
    expect(await store.list(session)).toEqual([]);
  });

  it("saves and retrieves a document", async () => {
    const saved = await store.save(
      session, await sample()
    );

    expect(await store.get(session, saved.id))
      .toEqual(saved);
  });

  it("persists across store instances", async () => {
    const saved = await store.save(
      session, await sample()
    );

    const restarted = new DocumentStore(root);

    expect(await restarted.get(session, saved.id))
      .toEqual(saved);
  });

  it("lists stored documents", async () => {
    await store.save(session, await sample("First"));
    await store.save(session, await sample("Second"));

    expect(await store.list(session)).toHaveLength(2);
  });

  it("deduplicates identical content", async () => {
    const first = await store.save(
      session, await sample()
    );

    const second = await store.save(
      session, await sample()
    );

    expect(first.id).toBe(second.id);
    expect(await store.list(session)).toHaveLength(1);
  });

  it("isolates document sessions", async () => {
    const saved = await store.save(
      session, await sample()
    );

    const other = randomUUID();

    expect(await store.list(other)).toEqual([]);

    await expect(
      store.get(other, saved.id)
    ).rejects.toThrow();
  });

  it("rejects unsafe session identifiers", async () => {
    await expect(
      store.list("../outside")
    ).rejects.toThrow();
  });

  it("rejects unsafe document identifiers", async () => {
    await expect(
      store.get(session, "../outside")
    ).rejects.toThrow();
  });

  it("enforces the session document limit", async () => {
    for (let i = 0; i < 5; i++) {
      await store.save(
        session, await sample(`Document ${i}`)
      );
    }

    await expect(
      store.save(session, await sample("Sixth"))
    ).rejects.toThrow("Session document limit");
  });

  it("detects modified stored content", async () => {
    const saved = await store.save(
      session, await sample()
    );

    const path = join(
      root, session, `${saved.id}.json`
    );

    const envelope = JSON.parse(
      await readFile(path, "utf8")
    );

    envelope.document.sections[0].text =
      "Modified content";

    envelope.document.characterCount =
      "Modified content".length;

    await writeFile(path, JSON.stringify(envelope));

    await expect(
      store.get(session, saved.id)
    ).rejects.toThrow("integrity mismatch");
  });

  it("rejects concurrent saves in one store", async () => {
    const first = await sample("First");
    const second = await sample("Second");

    const results = await Promise.allSettled([
      store.save(session, first),
      store.save(session, second)
    ]);

    expect(
      results.filter(r => r.status === "fulfilled")
    ).toHaveLength(1);

    expect(
      results.filter(r => r.status === "rejected")
    ).toHaveLength(1);
  });
});
