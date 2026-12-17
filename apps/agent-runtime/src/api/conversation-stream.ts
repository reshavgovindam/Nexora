import type {
  IncomingMessage,
  ServerResponse
} from "node:http";

import {
  conversationSchema,
  streamConversation
} from "../conversation/respond.js";

let active = false;

export async function handleConversationStream(
  req: IncomingMessage,
  res: ServerResponse
) {
  function reject(status: number, error: string) {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    });
    res.end(JSON.stringify({ error }));
  }

  if (active) {
    req.resume();
    return reject(429, "Conversation already active");
  }

  if (req.headers["content-type"]?.split(";")[0].trim()
      !== "application/json") {
    req.resume();
    return reject(400, "JSON required");
  }

  active = true;

  const controller = new AbortController();
  const disconnect = () => controller.abort();

  res.once("close", disconnect);

  try {
    const chunks: Buffer[] = [];
    let size = 0;

    for await (const chunk of req) {
      const data = Buffer.from(chunk);
      size += data.length;

      if (size > 16384) {
        reject(413, "Request too large");
        return;
      }

      chunks.push(data);
    }

    let input: unknown;

    try {
      input = conversationSchema.parse(
        JSON.parse(Buffer.concat(chunks).toString("utf8"))
      );
    } catch {
      return reject(400, "Invalid conversation request");
    }

    controller.signal.throwIfAborted();

    res.writeHead(200, {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
      "X-Accel-Buffering": "no"
    });

    res.flushHeaders();

    for await (const text of streamConversation(
      input, controller.signal
    )) {
      controller.signal.throwIfAborted();

      res.write(JSON.stringify({
        type: "delta",
        text
      }) + "\n");
    }

    if (!controller.signal.aborted) {
      res.end(JSON.stringify({
        type: "done",
        settlement: false
      }) + "\n");
    }

  } catch {
    if (!res.destroyed && !res.writableEnded) {
      if (res.headersSent) {
        res.end(JSON.stringify({
          type: "error",
          error: "Generation interrupted"
        }) + "\n");
      } else {
        reject(500, "Conversation unavailable");
      }
    }
  } finally {
    active = false;
    res.off("close", disconnect);
  }
}
