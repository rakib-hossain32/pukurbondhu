import { z } from "zod";
import {
  CurrencySchema,
  DateTimeSchema,
  MoneyInputSchema,
  ReasonSchema,
} from "./billing-shared.js";

export const PlanCodeSchema = z.enum([
  "FREE",
  "TRIAL",
  "STANDARD",
  "PRO",
  "TEAM",
]);

export const EntitlementsSchema = z
  .record(
    z.string().trim().min(1).max(80),
    z.union([z.string().max(200), z.number().finite(), z.boolean()])
  )
  .refine((value) => Object.keys(value).length <= 50, {
    message: "At most 50 entitlement keys are allowed.",
  });

export const ListPlansQuerySchema = z.object({
  includeInactive: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});

export const PlanCodeParamsSchema = z.object({
  code: PlanCodeSchema,
});

export const CreatePlanSchema = z.object({
  code: PlanCodeSchema,
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).default(""),
  isActive: z.boolean().default(true),
  entitlements: EntitlementsSchema.default({}),
  reason: ReasonSchema,
});

export const UpdatePlanSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(300).optional(),
    isActive: z.boolean().optional(),
    entitlements: EntitlementsSchema.optional(),
    reason: ReasonSchema,
  })
  .refine(
    (body) =>
      body.name !== undefined ||
      body.description !== undefined ||
      body.isActive !== undefined ||
      body.entitlements !== undefined,
    { message: "At least one plan field must be provided.", path: ["body"] }
  );

export const AddPlanPriceSchema = z.object({
  currency: CurrencySchema,
  amount: MoneyInputSchema,
  billingInterval: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
  effectiveFrom: DateTimeSchema,
  reason: ReasonSchema,
});

export type ListPlansQuery = z.infer<typeof ListPlansQuerySchema>;
export type CreatePlanInput = z.infer<typeof CreatePlanSchema>;
export type UpdatePlanInput = z.infer<typeof UpdatePlanSchema>;
export type AddPlanPriceInput = z.infer<typeof AddPlanPriceSchema>;
export type PlanCodeParams = z.infer<typeof PlanCodeParamsSchema>;
