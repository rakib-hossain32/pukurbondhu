import { z } from "zod";
import {
  CurrencySchema,
  DateTimeSchema,
  PaginationFields,
  PositiveMoneyInputSchema,
  ProviderSchema,
  ReasonSchema,
} from "./billing-shared.js";

const EventTypeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .transform((value) => value.toUpperCase())
  .refine((value) => /^[A-Z0-9_]{2,40}$/.test(value), {
    message: "Event type must contain only uppercase letters, digits and underscores.",
  });

const ProviderReferenceSchema = z.string().trim().min(1).max(160);

export const ImportProviderEventSchema = z.object({
  provider: ProviderSchema,
  providerTransactionId: z.string().trim().min(2).max(160),
  eventType: EventTypeSchema,
  providerReference: ProviderReferenceSchema.optional(),
  invoiceNumber: z.string().trim().min(1).max(80).optional(),
  amount: PositiveMoneyInputSchema,
  currency: CurrencySchema,
  occurredAt: DateTimeSchema,
  evidenceReference: z.string().trim().min(3).max(200),
  payload: z
    .record(z.string(), z.unknown())
    .refine((value) => JSON.stringify(value).length <= 20000, {
      message: "Provider event payload is too large.",
    }),
  reason: ReasonSchema,
});

export const ListProviderEventsQuerySchema = z.object({
  status: z
    .enum(["UNPROCESSED", "MATCHED", "MISMATCH", "IGNORED"])
    .optional(),
  provider: ProviderSchema.optional(),
  ...PaginationFields,
});

export const ResolveProviderEventSchema = z
  .object({
    decision: z.enum(["MATCH", "MISMATCH", "IGNORE"]),
    matchedPaymentId: z.string().uuid().optional(),
    matchedRefundId: z.string().uuid().optional(),
    matchedAttemptId: z.string().uuid().optional(),
    resolutionNote: z.string().trim().min(5).max(500),
    reason: ReasonSchema,
  })
  .superRefine((body, ctx) => {
    const targets = [
      body.matchedPaymentId,
      body.matchedRefundId,
      body.matchedAttemptId,
    ].filter((value) => value !== undefined);

    if (body.decision === "MATCH" && targets.length !== 1) {
      ctx.addIssue({
        code: "custom",
        path: ["matchedPaymentId"],
        message: "MATCH requires exactly one reconciliation target.",
      });
    }
    if (body.decision !== "MATCH" && targets.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["decision"],
        message: "Reconciliation targets are only allowed when decision is MATCH.",
      });
    }
  });

export type ImportProviderEventInput = z.infer<
  typeof ImportProviderEventSchema
>;
export type ListProviderEventsQuery = z.infer<
  typeof ListProviderEventsQuerySchema
>;
export type ResolveProviderEventInput = z.infer<
  typeof ResolveProviderEventSchema
>;
