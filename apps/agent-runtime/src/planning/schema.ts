import { z } from "zod";

export const stepSchema = z.discriminatedUnion(
  "action",
  [
    z.object({
      action: z.literal("purchase_service"),
      serviceId: z.string().min(1).max(100),
      description: z.string().min(1).max(500)
    }).strict(),

    z.object({
      action: z.literal("analyze"),
      description: z.string().min(1).max(500)
    }).strict(),

    z.object({
      action: z.literal("deliver"),
      description: z.string().min(1).max(500)
    }).strict()
  ]
);

export const planSchema = z.object({
  summary: z.string().min(1).max(1000),

  steps: z.array(stepSchema).min(1).max(6),

  completionCriteria: z.string().min(1).max(1000)
}).strict();

export type Plan = z.infer<typeof planSchema>;
