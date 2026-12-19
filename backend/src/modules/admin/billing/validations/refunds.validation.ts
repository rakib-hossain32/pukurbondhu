import { z } from "zod";
import {
  CurrencySchema,
  PaginationFields,
  PositiveMoneyInputSchema,
  ReasonSchema,
} from "./billing-shared.js";

export const CreateRefundSchema = z.object({
  billingPaymentId: z.string().uuid(),
  amount: PositiveMoneyInputSchema,
  currency: CurrencySchema.optional(),
  reason: ReasonSchema,
});

export const ReviewRefundSchema = z.object({
  reviewNote: z.string().trim().min(2).max(500).optional(),
  reason: ReasonSchema,
});

export const ExecuteRefundSchema = z.object({
  providerRefundReference: z.string().trim().min(2).max(160),
  reason: ReasonSchema,
});

export const ListRefundsQuerySchema = z.object({
  status: z
    .enum(["PENDING", "APPROVED", "REJECTED", "EXECUTED"])
    .optional(),
  farmId: z.string().uuid().optional(),
  invoiceId: z.string().uuid().optional(),
  ...PaginationFields,
});

export type CreateRefundInput = z.infer<typeof CreateRefundSchema>;
export type ReviewRefundInput = z.infer<typeof ReviewRefundSchema>;
export type ExecuteRefundInput = z.infer<typeof ExecuteRefundSchema>;
export type ListRefundsQuery = z.infer<typeof ListRefundsQuerySchema>;
