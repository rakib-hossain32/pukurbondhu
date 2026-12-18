import { FeedingSession } from "../../../../generated/prisma/client.js";
import { z } from "zod";

export const FeedLogCreateSchema = z.object({
  clientMutationId: z.string().min(4).max(120).optional(),
  pondId: z.string().uuid(),
  feedProductId: z.string().uuid(),
  occurredAt: z.string().datetime(),
  quantity: z.number().positive("পরিমাণ শূন্যের বেশি হতে হবে।"),
  unit: z.enum(["kg"]).default("kg"),
  session: z
    .enum([
      "morning",
      "noon",
      "afternoon",
      "evening",
      "MORNING",
      "NOON",
      "AFTERNOON",
      "EVENING",
    ])
    .default("morning"),
  note: z.string().max(400).nullable().optional(),
  overrideReasonBn: z.string().max(240).optional(),
  source: z.string().max(60).optional(),
});

export type FeedLogCreateInput = z.infer<typeof FeedLogCreateSchema>;

export function normalizeFeedingSession(val: string): FeedingSession {
  return val.toUpperCase() as FeedingSession;
}
