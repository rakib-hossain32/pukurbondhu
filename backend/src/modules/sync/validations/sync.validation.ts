import { z } from "zod";
import { CreateExpenseSchema, VoidExpenseSchema } from "../../expenses/validations/expenses.validation.js";
import { UpdatePondSchema } from "../../ponds/validations/ponds.validation.js";
import { WaterLogSchema } from "../../water-quality/validations/water-quality.validation.js";

export const PushOperationSchema = z.object({
  clientMutationId: z.string().min(4).max(120),
  farmId: z.string().uuid(),
  entityType: z.enum(["POND", "FEED_LOG", "EXPENSE", "WATER_LOG"]),
  entityId: z.string().uuid().optional(),
  operation: z.enum(["CREATE", "UPDATE", "VOID", "ARCHIVE"]),
  baseVersion: z.number().int().positive().nullable().optional(),
  payload: z.record(z.string(), z.unknown()),
});

export const SyncPushSchema = z.object({
  deviceId: z.string().min(2).max(120),
  operations: z.array(PushOperationSchema).min(1).max(50),
});

export const SyncPullQuerySchema = z.object({
  farmId: z.string().uuid(),
  cursor: z.string().regex(/^\d+$/).default("0"),
});

export const SyncFeedLogPayloadSchema = z.object({
  cycleId: z.string().uuid(),
  pondId: z.string().uuid(),
  feedProductId: z.string().uuid(),
  occurredAt: z.string().datetime(),
  quantityKg: z.number().positive(),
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
    .default("MORNING"),
  note: z.string().max(400).nullable().optional(),
  overrideReasonBn: z.string().max(240).optional(),
});

export const SyncWaterLogPayloadSchema = WaterLogSchema.extend({
  cycleId: z.string().uuid(),
  pondId: z.string().uuid().optional(),
});

export const SyncExpenseCreatePayloadSchema = CreateExpenseSchema.extend({
  cycleId: z.string().uuid().nullable().optional(),
  pondId: z.string().uuid().nullable().optional(),
});

export const SyncExpenseVoidPayloadSchema = VoidExpenseSchema;
export const SyncPondUpdatePayloadSchema = UpdatePondSchema;

export type SyncPushInput = z.infer<typeof SyncPushSchema>;
export type SyncPushOperationInput = z.infer<typeof PushOperationSchema>;
export type SyncPullQueryInput = z.infer<typeof SyncPullQuerySchema>;
