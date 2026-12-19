import { z } from "zod";
import {
  isValidCurrencyCode,
  normalizeCurrencyCode,
} from "../../../../common/domain/currency.js";
import {
  normalizeDecimalString,
  parseDecimalToMinorUnits,
} from "../../../../common/domain/money.js";

const MONEY_INPUT_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;
const PROVIDER_PATTERN = /^[A-Z0-9_]{2,40}$/;

export const MoneyInputSchema = z
  .union([z.string(), z.number()])
  .transform((value, ctx) => {
    const raw = typeof value === "number" ? String(value) : value.trim();
    if (!MONEY_INPUT_PATTERN.test(raw)) {
      ctx.addIssue({
        code: "custom",
        message: "Amount must be a non-negative decimal with at most 2 fractional digits.",
      });
      return z.NEVER;
    }
    return normalizeDecimalString(raw, 2);
  });

export const PositiveMoneyInputSchema = MoneyInputSchema.refine(
  (value) => parseDecimalToMinorUnits(value, 2) > 0n,
  { message: "Amount must be greater than zero." }
);

export const CurrencySchema = z.string().transform((value, ctx) => {
  const normalized = normalizeCurrencyCode(value);
  if (!isValidCurrencyCode(normalized)) {
    ctx.addIssue({
      code: "custom",
      message: "Currency must be a 3-letter ISO-style uppercase code.",
    });
    return z.NEVER;
  }
  return normalized;
});

export const ProviderSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .transform((value) => value.toUpperCase())
  .refine((value) => PROVIDER_PATTERN.test(value), {
    message: "Provider must contain only uppercase letters, digits and underscores.",
  });

export const ReasonSchema = z.string().trim().min(5).max(300);

export const DateTimeSchema = z.string().datetime();

export const PaginationFields = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};
