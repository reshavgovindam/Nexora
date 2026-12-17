import {
  mkdir,
  writeFile,
  readFile
} from "node:fs/promises";

import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  artifactSchema,
  type Artifact
} from "./schema.js";

import {
  hashContent,
  verifyContent
} from "./hash.js";

const ARTIFACT_DIRECTORY =
  resolve("data", "artifacts");

type ArtifactInput = Omit<
  Artifact,
  "id" | "contentHash" | "createdAt"
>;

export async function createArtifact(
  input: ArtifactInput,
  directory = ARTIFACT_DIRECTORY
): Promise<Artifact> {
  const artifact = artifactSchema.parse({
    ...input,
    id: randomUUID(),
    contentHash: hashContent(input.content),
    createdAt: new Date().toISOString()
  });

  await mkdir(directory, {
    recursive: true
  });

  await writeFile(
    resolve(directory, `${artifact.id}.json`),
    JSON.stringify(artifact, null, 2),
    {
      encoding: "utf8",
      flag: "wx"
    }
  );

  return artifact;
}

export async function getArtifact(
  id: string,
  directory = ARTIFACT_DIRECTORY
): Promise<Artifact> {
  z.string().uuid().parse(id);

  const content = await readFile(
    resolve(directory, `${id}.json`),
    "utf8"
  );

  const artifact = artifactSchema.parse(
    JSON.parse(content)
  );

  if (artifact.id !== id) {
    throw new Error("Artifact identity mismatch");
  }

  if (!verifyContent(
    artifact.content,
    artifact.contentHash
  )) {
    throw new Error(
      "Artifact integrity verification failed"
    );
  }

  return artifact;
}
