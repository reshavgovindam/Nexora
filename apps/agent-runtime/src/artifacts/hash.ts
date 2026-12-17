import { createHash } from "node:crypto";

export function hashContent(content: string): string {
  return createHash("sha256")
    .update(content, "utf8")
    .digest("hex");
}

export function verifyContent(
  content: string,
  expectedHash: string
): boolean {
  return hashContent(content) === expectedHash;
}
