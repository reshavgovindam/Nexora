import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";


type Context = {
  params: Promise<{ path: string[] }>;
};

const uuid =
  "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

const readable = [
  /^health$/,
  /^tasks$/,
  /^settlements$/,
  new RegExp(`^tasks/${uuid}$`),
  new RegExp(`^tasks/${uuid}/(plan|plan-review|authorization|report)$`),
  new RegExp(`^artifacts/${uuid}$`),
  /^agents\/[123](\/memory)?$/
];

const writable = [
  /^conversation(\/stream)?$/,
  /^tasks$/,
  new RegExp(`^tasks/${uuid}/(plan|approve|execute|recover|pay)$`)
];

async function proxy(req: NextRequest, context: Context) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { error: "Local development only" },
      { status: 403 }
    );
  }


  const host = req.headers.get("host");

  if (!["localhost:3000", "127.0.0.1:3000"].includes(host ?? "")) {
    return NextResponse.json(
      { error: "Invalid request host" },
      { status: 403 }
    );
  }

  const { path } = await context.params;
  const route = path.join("/");
  const method = req.method;

  const allowed = method === "GET"
    ? readable
    : writable;

  if (!allowed.some(pattern => pattern.test(route))) {
    return NextResponse.json(
      { error: "Unsupported runtime route" },
      { status: 403 }
    );
  }

  if (method === "POST") {
    const origin = req.headers.get("origin");

    if (![
      "http://localhost:3000",
      "http://127.0.0.1:3000"
    ].includes(origin ?? "")) {
      return NextResponse.json(
        { error: "Invalid request origin" },
        { status: 403 }
      );
    }

    if (
      req.headers.get("content-type")
        ?.split(";")[0].trim() !== "application/json"
    ) {
      return NextResponse.json(
        { error: "JSON required" },
        { status: 400 }
      );
    }
  }

  try {
    const token = (
      await readFile(
        join(homedir(), ".config", "nexora", "api-token"),
        "utf8"
      )
    ).trim();

    const body = method === "POST"
      ? await req.text()
      : undefined;

    if (body && Buffer.byteLength(body) > 16384) {
      return NextResponse.json(
        { error: "Request too large" },
        { status: 413 }
      );
    }

    const response = await fetch(
      `http://127.0.0.1:4100/${route}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body,
        cache: "no-store",
        redirect: "error",
        signal: route === "conversation/stream"
          ? AbortSignal.any([
              req.signal,
              AbortSignal.timeout(180000)
            ])
          : AbortSignal.timeout(180000)
      }
    );

    if (
      route === "conversation/stream" &&
      response.ok
    ) {
      if (
        !response.body ||
        !response.headers.get("content-type")
          ?.startsWith("application/x-ndjson")
      ) {
        await response.body?.cancel();
        return NextResponse.json(
          { error: "Invalid runtime stream" },
          { status: 502 }
        );
      }

      return new NextResponse(response.body, {
        status: response.status,
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-store, no-transform",
          "X-Content-Type-Options": "nosniff",
          "X-Accel-Buffering": "no"
        }
      });
    }

    return new NextResponse(await response.text(), {
      status: response.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      }
    });
  } catch {
    return NextResponse.json(
      { error: "Runtime unavailable or request interrupted" },
      { status: 503 }
    );
  }
}

export async function GET(req: NextRequest, context: Context) {
  return proxy(req, context);
}

export async function POST(req: NextRequest, context: Context) {
  return proxy(req, context);
}
