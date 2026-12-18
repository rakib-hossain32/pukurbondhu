import { z } from "zod";

export const CreateFeedProductSchema = z.object({
  nameBn: z.string().min(1).max(120),
  brandBn: z.string().min(1).max(100),
  feedTypeBn: z.string().min(1).max(100),
  categoryBn: z.string().min(1).max(100),
  openingKg: z.number().nonnegative().default(0),
  minAlertKg: z.number().nonnegative().default(50),
  pricePerKg: z.number().nonnegative(),
  supplierBn: z.string().max(120).default(""),
});

export const FeedPurchaseSchema = z.object({
  feedProductId: z.string().uuid(),
  supplierBn: z.string().min(1).max(120),
  purchaseDate: z.string().date(),
  quantityKg: z.number().positive(),
  unitCost: z.number().nonnegative(),
  paymentStatus: z.enum(["PAID", "PARTIAL", "DUE"]).default("PAID"),
  notesBn: z.string().max(400).default(""),
});

export const AdjustInventorySchema = z.object({
  feedProductId: z.string().uuid(),
  movementType: z.enum(["RETURN", "TRANSFER_IN", "SPOILAGE", "TRANSFER_OUT", "ADJUSTMENT"]),
  quantityDeltaKg: z.number().refine((v) => v !== 0, "Zero delta is invalid"),
  reasonBn: z.string().min(3).max(240),
});

export type CreateFeedProductInput = z.infer<typeof CreateFeedProductSchema>;
export type FeedPurchaseInput = z.infer<typeof FeedPurchaseSchema>;
export type AdjustInventoryInput = z.infer<typeof AdjustInventorySchema>;
