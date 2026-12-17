import { respondToConversation } from "../conversation/respond.js";
import {
  approvePayment,
  paymentConfirmationSchema
} from "../missions/payment-authorization.js";

import {
  executeSettlement
} from "../settlement/execute.js";

import {
  getSettlement
} from "../settlement/journal.js";

import {
  reconcileSettlement
} from "../settlement/reconcile.js";

import type { IncomingMessage } from "node:http";
import { z } from "zod";
import { createTask } from "../tasks/create.js";

import {
  planMission,
  executeMission,
  recoverMission
} from "../missions/orchestrator.js";

import {
  approveMission,
  requireMissionAuthorization,
  inspectMissionPlan
} from "../missions/authorization.js";

const uuid = z.string().uuid();

const createSchema = z.object({
  agentId: z.enum(["1", "2", "3"]),
  objective: z.string().trim().min(10).max(2000),
  budgetETH: z.string().regex(
    /^\d{1,18}(\.\d{1,18})?$/
  )
}).strict();

const approveSchema = z.object({
  planHash: z.string().regex(/^[a-f0-9]{64}$/)
}).strict();

const executeSchema = z.object({
  planHash: z.string().regex(/^[a-f0-9]{64}$/),
  confirm: z.literal(true)
}).strict();

const emptySchema = z.object({}).strict();

export class MissionRequestError extends Error {}

async function readBody(req: IncomingMessage) {
  const type = req.headers["content-type"]
    ?.split(";")[0].trim();

  if (type !== "application/json") {
    throw new MissionRequestError(
      "Content-Type must be application/json"
    );
  }

  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of req) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;

    if (size > 16384) {
      throw new MissionRequestError(
        "Request body too large"
      );
    }

    chunks.push(buffer);
  }

  try {
    return JSON.parse(
      Buffer.concat(chunks).toString("utf8")
    );
  } catch {
    throw new MissionRequestError("Invalid JSON");
  }
}

const activeMissions = new Set<string>();

async function exclusive<T>(
  taskId: string,
  action: () => Promise<T>
) {
  if (activeMissions.has(taskId)) {
    throw new MissionRequestError("Mission is busy");
  }

  activeMissions.add(taskId);

  try {
    return await action();
  } finally {
    activeMissions.delete(taskId);
  }
}

export async function handleMissionRequest(
  req: IncomingMessage,
  parts: string[]
) {
  if (
    req.method === "POST" &&
    parts.length === 1 &&
    parts[0] === "conversation"
  ) {
    const input = await readBody(req);
    return exclusive("local-conversation", async () => ({
      status: 200,
      body: await respondToConversation(input)
    }));
  }

  if (parts[0] !== "tasks") {
    return null;
  }

  if (
    req.method === "POST" &&
    parts.length === 1
  ) {
    const body = createSchema.parse(
      await readBody(req)
    );

    const task = await createTask(
      BigInt(body.agentId),
      body.objective,
      body.budgetETH
    );

    return {
      status: 201,
      body: { task }
    };
  }

  if (parts.length !== 3) {
    return null;
  }

  const action = parts[2];

  if (
    req.method === "GET" &&
    action === "authorization"
  ) {
    const taskId = uuid.parse(parts[1]);

    const result =
      await requireMissionAuthorization(taskId);

    return {
      status: 200,
      body: {
        authorization: result.authorization
      }
    };
  }

  if (
    req.method === "GET" &&
    action === "plan-review"
  ) {
    const taskId = uuid.parse(parts[1]);
    const result = await inspectMissionPlan(taskId);

    return {
      status: 200,
      body: {
        plan: result.plan,
        planHash: result.planHash
      }
    };
  }

  if (req.method !== "POST") {
    return null;
  }

  if (![
    "plan",
    "approve",
    "execute",
    "recover",
    "pay"
  ].includes(action)) {
    return null;
  }

  const taskId = uuid.parse(parts[1]);
  const raw = await readBody(req);

  return exclusive(taskId, async () => {
    if (action === "plan") {
      emptySchema.parse(raw);

      return {
        status: 201,
        body: await planMission(taskId)
      };
    }

    if (action === "approve") {
      const body = approveSchema.parse(raw);

      return {
        status: 201,
        body: {
          authorization: await approveMission(
            taskId,
            body.planHash
          )
        }
      };
    }

    if (action === "pay") {
      if (process.env.NEXORA_ENABLE_PAYMENTS !== "true") {
        throw new MissionRequestError(
          "Payment execution is disabled"
        );
      }

      const confirmation =
        paymentConfirmationSchema.parse(raw);

      const record = await getSettlement(
        confirmation.settlementId
      );

      if (record.taskId !== taskId) {
        throw new MissionRequestError(
          "Settlement belongs to another mission"
        );
      }

      await approvePayment(confirmation);

      await executeSettlement(record.id);

      return {
        status: 200,
        body: await reconcileSettlement(record.id)
      };
    }

    if (action === "execute") {
      const body = executeSchema.parse(raw);

      const mission =
        await requireMissionAuthorization(taskId);

      if (mission.planHash !== body.planHash) {
        throw new MissionRequestError(
          "Approved plan hash mismatch"
        );
      }

      return {
        status: 200,
        body: await executeMission(taskId)
      };
    }

    emptySchema.parse(raw);

    return {
      status: 200,
      body: await recoverMission(taskId)
    };
  });
}
