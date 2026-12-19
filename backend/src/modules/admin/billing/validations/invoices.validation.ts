import { z } from "zod";
import {
  CurrencySchema,
  DateTimeSchema,
  PaginationFields,
  PositiveMoneyInputSchema,
  ReasonSchema,
} from "./billing-shared.js";

const MAX_PERIOD_MS = 366 * 24 * 60 * 60 * 1000;

export const CreateInvoiceSchema = z
  .object({
    farmId: z.string().uuid(),
    periodStart: DateTimeSchema,
    periodEnd: DateTimeSchema,
    dueAt: DateTimeSchema,
    amount: PositiveMoneyInputSchema.optional(),
    currency: CurrencySchema.optional(),
    reason: ReasonSchema,
  })
  .superRefine((body, ctx) => {
    const start = new Date(body.periodStart).getTime();
    const end = new Date(body.periodEnd).getTime();
    const due = new Date(body.dueAt).getTime();
    if (end <= start) {
      ctx.addIssue({
        code: "custom",
        path: ["periodEnd"],
        message: "Billing period end must be after period start.",
      });
    } else if (end - start > MAX_PERIOD_MS) {
      ctx.addIssue({
        code: "custom",
        path: ["periodEnd"],
        message: "Billing period cannot exceed 366 days.",
      });
    }
    if (due < start) {
      ctx.addIssue({
        code: "custom",
        path: ["dueAt"],
        message: "Due date cannot be before the billing period start.",
      });
    }
  });

export const ListInvoicesQuerySchema = z.object({
  farmId: z.string().uuid().optional(),
  status: z
    .enum(["ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOID"])
    .optional(),
  ...PaginationFields,
});

export const VoidInvoiceSchema = z.object({
  reason: ReasonSchema,
});

export type CreateInvoiceInput = z.infer<typeof CreateInvoiceSchema>;
export type ListInvoicesQuery = z.infer<typeof ListInvoicesQuerySchema>;
export type VoidInvoiceInput = z.infer<typeof VoidInvoiceSchema>;
