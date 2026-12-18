import { z } from "zod";

export const RecordPaymentSchema = z.object({
  amount: z.number().positive(),
  paymentDate: z.string().date(),
  method: z.enum(["CASH", "BKASH", "NAGAD", "BANK", "OTHER"]).default("CASH"),
  referenceNo: z.string().max(100).default(""),
  notesBn: z.string().max(400).default(""),
});

export type RecordPaymentInput = z.infer<typeof RecordPaymentSchema>;
