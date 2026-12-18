import { z } from "zod";

export const UpdateSubscriptionSchema = z.object({
  plan: z.enum(["FREE", "TRIAL", "STANDARD", "PRO", "TEAM"]).optional(),
  status: z
    .enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED", "EXPIRED"])
    .optional(),
  endAt: z.string().datetime().nullable().optional(),
  monthlyPriceBdt: z.number().nonnegative().optional(),
  reason: z.string().min(5).max(300),
});

export type UpdateSubscriptionInput = z.infer<typeof UpdateSubscriptionSchema>;
