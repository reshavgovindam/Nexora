import { NextRequest, NextResponse } from "next/server";
import { signSession, verifySession, newSession } from "@/lib/security/document-session";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";


const COOKIE = "nexora_document_session";
let active = false;

function fail(error: string, status: number) {
  return NextResponse.json({ error }, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const host = req.headers.get("host");

  if (
    process.env.NODE_ENV !== "development" ||
    !["localhost:3000", "127.0.0.1:3000"].includes(host ?? "") ||
    req.headers.get("origin") !== `http://${host}`
  ) return fail("Forbidden", 403);

  const { action } = await context.params;

  if (!["upload", "list", "analyze", "delete"].includes(action)) {
    return fail("Unknown operation", 404);
  }

  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return fail("JSON required", 415);
  }

  const limit = action === "upload"
    ? Math.ceil(10485760 / 3) * 4 + 2048
    : 8192;

  if (Number(req.headers.get("content-length") ?? 0) > limit) {
    return fail("Request too large", 413);
  }

  if (active) return fail("Document engine is busy", 429);

  active = true;

  try {
    const reader = req.body?.getReader();
    if (!reader) return fail("Body required", 400);

    const chunks: Uint8Array[] = [];
    let size = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        size += value.byteLength;

        if (size > limit) {
          await reader.cancel();
          return fail("Request too large", 413);
        }

        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    let input;

    try {
      input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return fail("Invalid JSON", 400);
    }

    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      Object.hasOwn(input, "sessionId")
    ) return fail("Invalid request", 400);

    const secret = Buffer.from(
      (await readFile(
        join(homedir(), ".config", "nexora", "document-session-secret"),
        "utf8"
      )).trim(),
      "hex"
    );

    if (secret.length !== 32) {
      return fail("Invalid session configuration", 503);
    }

    const existing = req.cookies.get(COOKIE)?.value;
    const sessionId = verifySession(existing, secret) ?? newSession();

    const token = (await readFile(
      join(homedir(), ".config", "nexora", "api-token"),
      "utf8"
    )).trim();

    const upstream = await fetch(
      `http://127.0.0.1:4100/documents/${action}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ ...input, sessionId }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.any([
          req.signal,
          AbortSignal.timeout(180000)
        ])
      }
    );

    const response = new NextResponse(
      await upstream.text(),
      {
        status: upstream.status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      }
    );

    response.cookies.set(COOKIE, signSession(sessionId, secret), {
      httpOnly: true,
      sameSite: "strict",
      path: "/api/documents",
      maxAge: 2592000
    });

    return response;
  } catch {
    return fail("Document service unavailable", 503);
  } finally {
    active = false;
  }
}
