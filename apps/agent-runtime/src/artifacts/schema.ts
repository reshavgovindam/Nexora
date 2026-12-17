import { z } from "zod";

export const artifactSchema = z.object({
  id: z.string().uuid(),

  taskId: z.string().uuid(),

  serviceId: z.string().min(1).max(100),

  providerId: z.string().regex(/^[1-9]\d*$/),

  consumerId: z.string().regex(/^[1-9]\d*$/),

  type: z.enum([
    "dataset",
    "analysis",
    "report",
    "inference",
    "benchmark"
  ]),

  title: z.string().min(1).max(200),

  content: z.string().min(1).max(1000000),

  contentHash: z.string().regex(/^[a-f0-9]{64}$/),

  createdAt: z.string().datetime()
}).strict();

export type Artifact = z.infer<typeof artifactSchema>;
