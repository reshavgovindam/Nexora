import { z } from "zod";

export const taskStatusSchema = z.enum([
  "pending",
  "planning",
  "planned",
  "executing",
  "completed",
  "failed",
  "cancelled"
]);

export const taskSchema = z.object({
  id: z.string().uuid(),

  agentId: z.string().regex(/^[1-9]\d*$/),

  objective: z.string().trim().min(10).max(2000),

  budgetWei: z.string().regex(/^[1-9]\d*$/),

  spentWei: z.string().regex(/^(0|[1-9]\d*)$/),

  status: taskStatusSchema,

  createdAt: z.string().datetime(),

  updatedAt: z.string().datetime()
}).strict().refine(
  task => BigInt(task.spentWei) <= BigInt(task.budgetWei),
  { message: "Task spending exceeds budget" }
);

export type Task = z.infer<typeof taskSchema>;

export type TaskStatus = z.infer<
  typeof taskStatusSchema
>;
