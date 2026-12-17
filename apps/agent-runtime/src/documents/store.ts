import {
  createHash,
  randomUUID
} from "node:crypto";

import {
  mkdir,
  open,
  lstat,
  rmdir,
  readdir,
  writeFile,
  rename,
  unlink
} from "node:fs/promises";

import { resolve, join } from "node:path";
import { constants } from "node:fs";
import { z } from "zod";

import { DOCUMENT_LIMITS } from "./limits.js";
import type { ExtractedDocument } from "./schema.js";

const uuid = z.uuid().refine(
  value => value === value.toLowerCase(),
  "Expected canonical UUID"
);

async function privateDirectory(path: string) {
  const info = await lstat(path);

  if (
    !info.isDirectory() ||
    info.isSymbolicLink() ||
    (info.mode & 0o077) !== 0 ||
    info.uid !== process.getuid?.()
  ) {
    throw new Error("Unsafe document directory");
  }
}

async function boundedRead(path: string) {
  const file = await open(
    path,
    constants.O_RDONLY |
    constants.O_NOFOLLOW |
    constants.O_NONBLOCK
  );

  try {
    const info = await file.stat();
    const limit = DOCUMENT_LIMITS.maxStoredDocumentBytes;

    if (
      !info.isFile() ||
      info.nlink !== 1 ||
      (info.mode & 0o077) !== 0 ||
      info.uid !== process.getuid?.() ||
      info.size > limit
    ) {
      throw new Error("Unsafe stored document");
    }

    const buffer = Buffer.alloc(limit + 1);
    let offset = 0;

    while (offset < buffer.length) {
      const { bytesRead } = await file.read(
        buffer,
        offset,
        buffer.length - offset,
        offset
      );

      if (bytesRead === 0) break;
      offset += bytesRead;
    }

    if (offset > limit) {
      throw new Error("Stored document exceeds limit");
    }

    return new TextDecoder("utf-8", {
      fatal: true
    }).decode(buffer.subarray(0, offset));
  } finally {
    await file.close();
  }
}

const documentSchema = z.object({
  id: uuid,
  sessionId: uuid,
  filename: z.string().min(1).max(180),
  type: z.enum(["pdf", "csv", "txt"]),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  sizeBytes: z.number().int().positive()
    .max(DOCUMENT_LIMITS.maxFileBytes),
  characterCount: z.number().int().positive()
    .max(DOCUMENT_LIMITS.maxExtractedCharacters),
  sections: z.array(z.object({
    reference: z.string().min(1).max(100),
    text: z.string().min(1)
  }).strict()).min(1).max(125000),
  createdAt: z.iso.datetime()
}).strict().refine(
  doc => doc.sections.reduce(
    (sum, section) => sum + section.text.length,
    0
  ) === doc.characterCount,
  "Document character count mismatch"
);

export type StoredDocument =
  z.infer<typeof documentSchema>;

const envelopeSchema = z.object({
  document: documentSchema,
  integrityHash: z.string().regex(/^[a-f0-9]{64}$/)
}).strict();

function fingerprint(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(value))
    .digest("hex");
}

export class DocumentStore {
  private readonly root: string;
  private writing = false;

  private async storageUsage() {
    await privateDirectory(this.root);

    const sessions = await readdir(this.root);

    if (sessions.length > DOCUMENT_LIMITS.maxSessions) {
      throw new Error("Document storage quota exceeded");
    }

    let bytes = 0;

    for (const session of sessions) {
      uuid.parse(session);

      const directory = join(this.root, session);
      await privateDirectory(directory);

      const files = await readdir(directory);

      for (const name of files) {
        const info = await lstat(join(directory, name));

        if (
          !info.isFile() ||
          info.isSymbolicLink() ||
          info.nlink !== 1 ||
          (info.mode & 0o077) !== 0 ||
          info.uid !== process.getuid?.()
        ) {
          throw new Error("Unsafe document storage entry");
        }

        bytes += info.size;

        if (bytes > DOCUMENT_LIMITS.maxStorageBytes) {
          throw new Error("Document storage quota exceeded");
        }
      }
    }

    return { bytes, sessions };
  }

  private readonly activeSessions =
    new Set<string>();

  constructor(root = resolve("data/documents")) {
    this.root = resolve(root);
  }

  private sessionPath(sessionId: string) {
    return join(this.root, uuid.parse(sessionId));
  }

  async list(sessionId: string): Promise<StoredDocument[]> {
    const directory = this.sessionPath(sessionId);

    let files: string[];

    try {
      await privateDirectory(this.root);
      await privateDirectory(directory);
      files = await readdir(directory);
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code === "ENOENT"
      ) {
        return [];
      }

      throw error;
    }

    const documents: StoredDocument[] = [];

    for (const file of files) {
      if (!file.endsWith(".json")) continue;

      const id = file.slice(0, -5);

      if (!uuid.safeParse(id).success) continue;

      documents.push(await this.get(sessionId, id));
    }

    return documents.sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    );
  }

  async get(
    sessionId: string,
    documentId: string
  ): Promise<StoredDocument> {
    const path = join(
      this.sessionPath(sessionId),
      `${uuid.parse(documentId)}.json`
    );

    await privateDirectory(this.root);
    await privateDirectory(this.sessionPath(sessionId));

    const raw = await boundedRead(path);

    const envelope = envelopeSchema.parse(
      JSON.parse(raw)
    );

    const doc = envelope.document;

    if (
      doc.sessionId !== sessionId ||
      doc.id !== documentId ||
      fingerprint(doc) !== envelope.integrityHash
    ) {
      throw new Error("Document integrity mismatch");
    }

    return doc;
  }


  async delete(
    sessionId: string,
    documentId: string
  ): Promise<void> {
    const directory = this.sessionPath(sessionId);

    if (this.activeSessions.has(sessionId)) {
      throw new Error("Document session is busy");
    }

    this.activeSessions.add(sessionId);

    try {
      await this.get(sessionId, documentId);

      await unlink(join(
        directory,
        `${uuid.parse(documentId)}.json`
      ));

      await rmdir(directory).catch(error => {
        if (!["ENOTEMPTY", "ENOENT"].includes(error.code)) {
          throw error;
        }
      });
    } finally {
      this.activeSessions.delete(sessionId);
    }
  }

  async save(
    sessionId: string,
    extracted: ExtractedDocument
  ): Promise<StoredDocument> {
    const directory = this.sessionPath(sessionId);

    if (this.activeSessions.has(sessionId)) {
      throw new Error("Document session is busy");
    }

    if (this.writing) {
      throw new Error("Document storage is busy");
    }

    this.activeSessions.add(sessionId);
    this.writing = true;

    try {
      await mkdir(this.root, {
        recursive: true,
        mode: 0o700
      });

      const usage = await this.storageUsage();

      if (
        !usage.sessions.includes(sessionId) &&
        usage.sessions.length >= DOCUMENT_LIMITS.maxSessions
      ) {
        throw new Error("Document storage quota exceeded");
      }

      await mkdir(directory, {
        recursive: true,
        mode: 0o700
      });

      await privateDirectory(directory);

      const existing = await this.list(sessionId);

      const duplicate = existing.find(
        doc =>
          doc.sha256 === extracted.sha256 &&
          doc.type === extracted.type
      );

      if (duplicate) return duplicate;

      if (
        existing.length >=
        DOCUMENT_LIMITS.maxDocumentsPerSession
      ) {
        throw new Error("Session document limit exceeded");
      }

      const document = documentSchema.parse({
        ...extracted,
        id: randomUUID(),
        sessionId,
        createdAt: new Date().toISOString()
      });

      const envelope = {
        document,
        integrityHash: fingerprint(document)
      };

      const serialized = JSON.stringify(envelope);
      const bytes = Buffer.byteLength(serialized, "utf8");

      if (
        bytes > DOCUMENT_LIMITS.maxStoredDocumentBytes ||
        usage.bytes + bytes > DOCUMENT_LIMITS.maxStorageBytes
      ) {
        throw new Error("Document storage quota exceeded");
      }

      const target = join(
        directory,
        `${document.id}.json`
      );

      const temporary =
        `${target}.${randomUUID()}.tmp`;

      try {
        await writeFile(
          temporary,
          serialized,
          {
            encoding: "utf8",
            flag: "wx",
            mode: 0o600,
            flush: true
          }
        );

        await rename(temporary, target);
      } finally {
        await unlink(temporary).catch(() => {});
      }

      return document;
    } finally {
      this.writing = false;
      this.activeSessions.delete(sessionId);
    }
  }
}
