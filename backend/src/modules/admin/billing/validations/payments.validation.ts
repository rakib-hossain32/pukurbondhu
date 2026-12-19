import { z } from "zod";
import {
  CurrencySchema,
  DateTimeSchema,
  PaginationFields,
  PositiveMoneyInputSchema,
  ProviderSchema,
  ReasonSchema,
} from "./billing-shared.js";

const ProviderReferenceSchema = z.string().trim().min(2).max(160);

export const CreatePaymentAttemptSchema = z.object({
  provider: ProviderSchema,
  providerReference: ProviderReferenceSchema.optional(),
  amount: PositiveMoneyInputSchema.optional(),
  currency: CurrencySchema.optional(),
  reason: ReasonSchema,
});

export const UpdatePaymentAttemptSchema = z
  .object({
    status: z.enum(["PENDING", "SUCCEEDED", "FAILED", "CANCELED"]).optional(),
    providerReference: ProviderReferenceSchema.optional(),
    failureCode: z.string().trim().min(1).max(80).optional(),
    failureMessage: z.string().trim().min(1).max(300).optional(),
    reason: ReasonSchema,
  })
  .superRefine((body, ctx) => {
    if (
      body.status === undefined &&
      body.providerReference === undefined &&
      body.failureCode === undefined &&
      body.failureMessage === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: "At least one payment attempt field must be provided.",
      });
    }
    if (
      (body.failureCode !== undefined || body.failureMessage !== undefined) &&
      body.status !== "FAILED"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: "Failure details are only valid when status is FAILED.",
      });
    }
    if (
      body.status === "FAILED" &&
      body.failureCode === undefined &&
      body.failureMessage === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["failureCode"],
        message: "A failure code or failure message is required for FAILED attempts.",
      });
    }
  });

export const RecordPaymentSchema = z.object({
  paymentAttemptId: z.string().uuid().optional(),
  provider: ProviderSchema,
  providerTransactionId: z.string().trim().min(2).max(160),
  providerReference: ProviderReferenceSchema.optional(),
  amount: PositiveMoneyInputSchema,
  currency: CurrencySchema,
  evidenceType: z.enum([
    "MANUAL_VERIFICATION",
    "PROVIDER_EVENT",
    "RECONCILIATION",
  ]),
  evidenceReference: z.string().trim().min(3).max(200),
  paidAt: DateTimeSchema,
  reason: ReasonSchema,
});

export const ListPaymentsQuerySchema = z.object({
  farmId: z.string().uuid().optional(),
  invoiceId: z.string().uuid().optional(),
  provider: ProviderSchema.optional(),
  ...PaginationFields,
});

export type CreatePaymentAttemptInput = z.infer<
  typeof CreatePaymentAttemptSchema
>;
export type UpdatePaymentAttemptInput = z.infer<
  typeof UpdatePaymentAttemptSchema
>;
export type RecordPaymentInput = z.infer<typeof RecordPaymentSchema>;
export type ListPaymentsQuery = z.infer<typeof ListPaymentsQuerySchema>;
