import { mkdir, readFile, writeFile, lstat } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";

import {
  getSettlement,
  listSettlements
} from "../settlement/journal.js";

import {
  requireMissionAuthorization
} from "./authorization.js";

import {
  verifyChainIdentity
} from "../settlement/chain-guard.js";

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const amount = z.string().regex(/^[1-9]\d{0,77}$/);

export const paymentApprovalSchema = z.object({
  settlementId: hash,
  taskId: z.string().uuid(),
  artifactId: z.string().uuid(),
  planHash: hash,
  contentHash: hash,
  amountWei: amount,
  recipientId: z.string(),
  approvedAt: z.string().datetime()
}).strict();

export const paymentConfirmationSchema = z.object({
  settlementId: hash,
  planHash: hash,
  contentHash: hash,
  amountWei: amount,
  recipientId: z.string(),
  confirm: z.literal(true)
}).strict();

type Confirmation = z.infer<
  typeof paymentConfirmationSchema
>;

async function inspectPayment(id: string) {
  hash.parse(id);

  await verifyChainIdentity();

  const record = await getSettlement(id);

  if (record.status !== "prepared") {
    throw new Error("Settlement is not prepared");
  }

  const mission = await requireMissionAuthorization(
    record.taskId
  );

  if (
    mission.task.status !== "pending" ||
    mission.authorization.agentId !== record.senderId ||
    mission.authorization.serviceId !== record.serviceId ||
    mission.authorization.recipientId !== record.recipientId ||
    mission.authorization.amountWei !== record.amountWei
  ) {
    throw new Error("Mission payment mismatch");
  }

  const records = (await listSettlements())
    .filter(item => item.taskId === record.taskId);

  if (
    records.length !== 1 ||
    records[0].id !== id
  ) {
    throw new Error("Conflicting mission settlements");
  }

  return { record, mission };
}

export async function approvePayment(
  confirmation: Confirmation
) {
  const input = paymentConfirmationSchema.parse(
    confirmation
  );

  const { record, mission } =
    await inspectPayment(input.settlementId);

  if (
    input.planHash !== mission.planHash ||
    input.contentHash !== record.contentHash ||
    input.amountWei !== record.amountWei ||
    input.recipientId !== record.recipientId
  ) {
    throw new Error("Payment confirmation mismatch");
  }

  try {
    await lstat(resolve(
      "data", "execution-locks", `${record.id}.lock`
    ));
    throw new Error(
      "Execution already attempted. Recovery required."
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  const approval = paymentApprovalSchema.parse({
    settlementId: record.id,
    taskId: record.taskId,
    artifactId: record.artifactId,
    planHash: mission.planHash,
    contentHash: record.contentHash,
    amountWei: record.amountWei,
    recipientId: record.recipientId,
    approvedAt: new Date().toISOString()
  });

  const directory = resolve(
    "data", "payment-authorizations"
  );

  await mkdir(directory, {
    recursive: true,
    mode: 0o700
  });

  await writeFile(
    resolve(directory, `${record.id}.json`),
    JSON.stringify(approval, null, 2),
    {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
      flush: true
    }
  );

  return approval;
}

export async function requirePaymentAuthorization(
  id: string
) {
  const { record, mission } =
    await inspectPayment(id);

  const approval = paymentApprovalSchema.parse(
    JSON.parse(await readFile(
      resolve(
        "data",
        "payment-authorizations",
        `${id}.json`
      ),
      "utf8"
    ))
  );

  if (
    approval.settlementId !== record.id ||
    approval.taskId !== record.taskId ||
    approval.artifactId !== record.artifactId ||
    approval.planHash !== mission.planHash ||
    approval.contentHash !== record.contentHash ||
    approval.amountWei !== record.amountWei ||
    approval.recipientId !== record.recipientId
  ) {
    throw new Error("Payment authorization mismatch");
  }

  return approval;
}
