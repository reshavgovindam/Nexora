import { z } from "zod";

export const decisionSchema =
  z.discriminatedUnion("action", [
    z.object({
      action: z.literal("idle"),
      reason: z.string().min(1).max(500)
    }).strict(),

    z.object({
      action: z.literal("purchase_service"),
      serviceId: z.string().min(1).max(100),
      reason: z.string().min(1).max(500)
    }).strict()
  ]);

export type ModelDecision =
  z.infer<typeof decisionSchema>;
