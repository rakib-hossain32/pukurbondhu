import { z } from "zod";
import { normalizeDecimalString } from "../../../../common/domain/money.js";

const MONEY_INPUT_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;

function normalizeMoneyInput(value: string | number, ctx: z.RefinementCtx): string {
  const raw = typeof value === "number" ? String(value) : value.trim();
  if (!MONEY_INPUT_PATTERN.test(raw)) {
    ctx.addIssue({
      code: "custom",
      message: "Amount must be a non-negative decimal with at most 2 fractional digits.",
    });
    return z.NEVER;
  }
  return normalizeDecimalString(raw, 2);
}

export const ListSubscriptionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().min(1).max(120).optional(),
  plan: z.enum(["FREE", "TRIAL", "STANDARD", "PRO", "TEAM"]).optional(),
  status: z
    .enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED", "EXPIRED"])
    .optional(),
});

export const SubscriptionEventsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export const UpdateSubscriptionSchema = z.object({
  plan: z.enum(["FREE", "TRIAL", "STANDARD", "PRO", "TEAM"]).optional(),
  status: z
    .enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED", "EXPIRED"])
    .optional(),
  endAt: z.string().datetime().nullable().optional(),
  monthlyPriceBdt: z
    .union([z.number(), z.string()])
    .transform(normalizeMoneyInput)
    .optional(),
  reason: z.string().min(5).max(300),
});

export type ListSubscriptionsQuery = z.infer<
  typeof ListSubscriptionsQuerySchema
>;
export type SubscriptionEventsQuery = z.infer<
  typeof SubscriptionEventsQuerySchema
>;
export type UpdateSubscriptionInput = z.infer<typeof UpdateSubscriptionSchema>;
