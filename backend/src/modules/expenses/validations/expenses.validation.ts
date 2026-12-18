import { z } from "zod";

export const CreateExpenseSchema = z.object({
  categoryBn: z.string().min(2).max(100),
  amount: z.number().positive(),
  currency: z.literal("BDT").default("BDT"),
  expenseDate: z.string().date(),
  paymentDate: z.string().date().optional(),
  supplierBn: z.string().max(120).default(""),
  paymentStatus: z.enum(["PAID", "PARTIAL", "DUE"]).default("PAID"),
  isInventoryPurchase: z.boolean().default(false),
  notesBn: z.string().max(400).default(""),
  clientMutationId: z.string().min(4).max(120).optional(),
});

export const VoidExpenseSchema = z.object({
  voidReasonBn: z.string().min(3, "বাতিলের কারণ উল্লেখ করা বাধ্যতামূলক।").max(300),
});

export type CreateExpenseInput = z.infer<typeof CreateExpenseSchema>;
export type VoidExpenseInput = z.infer<typeof VoidExpenseSchema>;
