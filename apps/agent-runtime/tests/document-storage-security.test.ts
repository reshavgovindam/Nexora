import { describe, expect, it } from "vitest";
import {
  mkdtemp, mkdir, writeFile, symlink,
  rm, chmod, truncate
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { DocumentStore } from "../src/documents/store.js";
import { extractDocument } from "../src/documents/extract.js";
import { DOCUMENT_LIMITS } from "../src/documents/limits.js";

async function fixture(
  run: (root: string, store: DocumentStore) => Promise<void>
) {
  const root = await mkdtemp(join(tmpdir(), "nexora-security-"));

  try {
    await run(root, new DocumentStore(root));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function sample() {
  return extractDocument(
    "sample.txt",
    new TextEncoder().encode("Security test document")
  );
}

describe("Storage security", () => {
  it("rejects symbolic link directories", async () => {
    await fixture(async (root, store) => {
      const session = randomUUID();

      await symlink(root, join(root, session));

      await expect(store.list(session))
        .rejects.toThrow("Unsafe document directory");
    });
  });

  it("rejects symbolic link documents", async () => {
    await fixture(async (root, store) => {
      const session = randomUUID();
      const id = randomUUID();
      const directory = join(root, session);

      await mkdir(directory, { mode: 0o700 });
      await symlink(root, join(directory, id + ".json"));

      await expect(store.get(session, id)).rejects.toThrow();
    });
  });

  it("rejects oversized stored files", async () => {
    await fixture(async (root, store) => {
      const session = randomUUID();
      const id = randomUUID();
      const directory = join(root, session);

      await mkdir(directory, { mode: 0o700 });

      const path = join(directory, id + ".json");
      await writeFile(path, "", { mode: 0o600 });

      await truncate(
        path,
        DOCUMENT_LIMITS.maxStoredDocumentBytes + 1
      );

      await expect(store.get(session, id)).rejects.toThrow();
    });
  });

  it("enforces the global session quota", async () => {
    await fixture(async (root, store) => {
      for (let i = 0; i < DOCUMENT_LIMITS.maxSessions; i++) {
        await mkdir(join(root, randomUUID()), { mode: 0o700 });
      }

      await expect(
        store.save(randomUUID(), await sample())
      ).rejects.toThrow("Document storage quota exceeded");
    });
  });

  it("enforces the global byte quota", async () => {
    await fixture(async (root, store) => {
      const directory = join(root, randomUUID());

      await mkdir(directory, { mode: 0o700 });

      const path = join(directory, randomUUID() + ".json");

      await writeFile(path, "", { mode: 0o600 });
      await truncate(path, DOCUMENT_LIMITS.maxStorageBytes);

      await expect(
        store.save(randomUUID(), await sample())
      ).rejects.toThrow("Document storage quota exceeded");
    });
  });

  it("rejects insecure file permissions", async () => {
    await fixture(async (root, store) => {
      const session = randomUUID();
      const id = randomUUID();
      const directory = join(root, session);

      await mkdir(directory, { mode: 0o700 });

      const path = join(directory, id + ".json");

      await writeFile(path, "{}", { mode: 0o600 });
      await chmod(path, 0o644);

      await expect(store.get(session, id))
        .rejects.toThrow("Unsafe stored document");
    });
  });
});
