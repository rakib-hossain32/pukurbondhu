import { z } from "zod";

export const CreateSaleSchema = z.object({
  buyerNameBn: z.string().min(2).max(120),
  buyerPhone: z.string().max(24).default(""),
  speciesBn: z.string().min(1).max(100),
  fishCount: z.number().int().nonnegative().default(0),
  weightKg: z.number().positive(),
  pricePerKg: z.number().nonnegative(),
  deductions: z.number().nonnegative().default(0),
  initialReceivedAmount: z.number().nonnegative().default(0),
  paymentMethod: z.enum(["CASH", "BKASH", "NAGAD", "BANK", "OTHER"]).default("CASH"),
  referenceNo: z.string().max(100).default(""),
  saleDate: z.string().date(),
  dueDate: z.string().date().optional(),
  notesBn: z.string().max(400).default(""),
});

export type CreateSaleInput = z.infer<typeof CreateSaleSchema>;
