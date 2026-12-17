import { createHash } from "node:crypto";
import { handleDocumentRequest } from "./documents.js";
import { handleConversationStream } from "./conversation-stream.js";
import {
  handleMissionRequest,
  MissionRequestError
} from "./missions.js";
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { readFile, lstat } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";

import { listTasks, getTask } from "../tasks/store.js";
import { getArtifact } from "../artifacts/store.js";
import { listSettlements } from "../settlement/journal.js";
import { getAgentMemory } from "../memory/store.js";
import { observeAgent } from "../blockchain/observe.js";
import { discoverDeliverableServices } from "../services/capabilities.js";

const PORT = 4100;
const HOST = "127.0.0.1";

const token = process.env.NEXORA_API_TOKEN;

if (!token || token.length < 32) {
  throw new Error("NEXORA_API_TOKEN is required");
}

const apiToken = Buffer.from(token);
const uuid = z.string().uuid();

function serialize(value: unknown) {
  return JSON.stringify(value, (_, item) =>
    typeof item === "bigint" ? item.toString() : item
  );
}

async function exists(path: string) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

const server = createServer(async (req, res) => {
  function send(status: number, body: unknown) {
    if (res.destroyed || res.writableEnded) return;
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });

    res.end(serialize(body));
  }

  try {
    const supplied = Buffer.from(
      req.headers.authorization ?? ""
    );

    const expected = Buffer.concat([
      Buffer.from("Bearer "),
      apiToken
    ]);

    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      return send(401, { error: "Unauthorized" });
    }



    const url = new URL(
      req.url ?? "/",
      "http://127.0.0.1"
    );

    const parts = url.pathname.split("/").filter(Boolean);

    if (
      req.method === "POST" &&
      url.pathname === "/conversation/stream"
    ) {
      await handleConversationStream(req, res);
      return;
    }

    const documentResponse =
      await handleDocumentRequest(req, parts, res);

    if (documentResponse) {
      return send(
        documentResponse.status,
        documentResponse.body
      );
    }

    const missionResponse =
      await handleMissionRequest(req, parts);

    if (missionResponse) {
      return send(
        missionResponse.status,
        missionResponse.body
      );
    }

    if (req.method !== "GET") {
      return send(405, {
        error: "Method not allowed"
      });
    }


    if (url.pathname === "/health") {
      return send(200, {
        service: "nexora-runtime",
        status: "online",
        mode: "mission-enabled",
        network: "local-anvil",
        paymentsEnabled:
          process.env.NEXORA_ENABLE_PAYMENTS === "true"
      });
    }

    if (url.pathname === "/tasks") {
      return send(200, {
        tasks: await listTasks()
      });
    }

    if (url.pathname === "/settlements") {
      return send(200, {
        settlements: await listSettlements()
      });
    }

    if (parts[0] === "tasks" && parts.length === 2) {
      const id = uuid.parse(parts[1]);
      const task = await getTask(id);

      const settlements = (await listSettlements())
        .filter(item => item.taskId === id);

      const paymentStates = await Promise.all(
        settlements.map(async record => ({
          settlementId: record.id,
          approvalExists: await exists(resolve(
            "data", "payment-authorizations", `${record.id}.json`
          )),
          executionAttempted: await exists(resolve(
            "data", "execution-locks", `${record.id}.lock`
          ))
        }))
      );

      const missionLockId = createHash("sha256")
        .update(`mission:${id}`)
        .digest("hex");

      const missionState = {
        planExists: await exists(resolve(
          "data", "plans", `${id}.json`
        )),
        authorizationExists: await exists(resolve(
          "data", "authorizations", `${id}.json`
        )),
        executionAttempted: await exists(resolve(
          "data", "mission-locks", `${missionLockId}.lock`
        )),
        reportExists: await exists(resolve(
          "data", "deliverables", `${id}.md`
        ))
      };

      return send(200, {
        task,
        settlements,
        missionState,
        paymentStates,
        paymentsEnabled:
          process.env.NEXORA_ENABLE_PAYMENTS === "true"
      });
    }

    if (parts[0] === "tasks" && parts.length === 3) {
      const id = uuid.parse(parts[1]);
      await getTask(id);

      if (parts[2] === "plan") {
        const raw = await readFile(
          resolve("data", "plans", id + ".json"),
          "utf8"
        );

        return send(200, {
          plan: JSON.parse(raw)
        });
      }

      if (parts[2] === "report") {
        const report = await readFile(
          resolve("data", "deliverables", id + ".md"),
          "utf8"
        );

        return send(200, { report });
      }
    }

    if (
      parts[0] === "artifacts" &&
      parts.length === 2
    ) {
      const id = uuid.parse(parts[1]);

      return send(200, {
        artifact: await getArtifact(id)
      });
    }

    if (
      parts[0] === "agents" &&
      parts.length >= 2
    ) {
      if (!["1", "2", "3"].includes(parts[1])) {
        return send(400, {
          error: "Unsupported agent"
        });
      }

      const id = BigInt(parts[1]);

      if (parts.length === 2) {
        return send(200, {
          agent: await observeAgent(id),
          services: discoverDeliverableServices(id)
        });
      }

      if (
        parts.length === 3 &&
        parts[2] === "memory"
      ) {
        return send(200, {
          memories: await getAgentMemory(id)
        });
      }
    }

    return send(404, { error: "Route not found" });

  } catch (error) {
      if (error instanceof MissionRequestError) {
        return send(400, {
          error: error.message
        });
      }

    if (error instanceof z.ZodError) {
      return send(400, {
        error: "Invalid request"
      });
    }

    if (
      (error as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return send(404, {
        error: "Resource not found"
      });
    }

    console.error("API failure:", error);

    return send(500, {
      error: "Runtime request failed"
    });
  }
});

server.requestTimeout = 15000;
server.headersTimeout = 10000;

server.listen(PORT, HOST, () => {
  console.log("");
  console.log("========================================");
  console.log(" NEXORA / RUNTIME API");
  console.log(" MODE: AUTHENTICATED MISSION CONTROL");
  console.log("========================================");
  console.log(`ADDRESS: http://${HOST}:${PORT}`);
  console.log("PAYMENT EXECUTION: APPROVAL REQUIRED");
  console.log("RUNTIME API: ONLINE");
});
