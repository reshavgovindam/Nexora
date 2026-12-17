import { z } from "zod";

export const settlementSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{64}$/),
  taskId: z.string().uuid(),
  artifactId: z.string().uuid(),
  serviceId: z.string().min(1),
  senderId: z.string().regex(/^[1-9]\d*$/),
  recipientId: z.string().regex(/^[1-9]\d*$/),
  amountWei: z.string().regex(/^[1-9]\d*$/),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  chainId: z.literal(31337),
  vaultAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  operator: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  purpose: z.string().min(1),
  status: z.enum([
    "prepared",
    "submitted",
    "confirmed",
    "reverted"
  ]),
  transactionHash: z.string()
    .regex(/^0x[a-fA-F0-9]{64}$/)
    .optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
}).strict().refine(
  record =>
    record.status === "prepared"
      ? record.transactionHash === undefined
      : record.transactionHash !== undefined,
  { message: "Invalid transaction hash for settlement status" }
);

export type SettlementRecord =
  z.infer<typeof settlementSchema>;
