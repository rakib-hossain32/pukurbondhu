import { z } from "zod";

export const CreateStockingSchema = z.object({
  speciesId: z.string().uuid().optional(),
  speciesBn: z.string().min(1).max(100),
  hatcheryBn: z.string().min(1).max(120),
  stockingDate: z.string().date(),
  fingerlingCount: z.number().int().positive(),
  avgInitialWeight: z.number().positive(),
  weightUnit: z.enum(["G", "KG"]).default("G"),
  unitPrice: z.number().nonnegative(),
  notesBn: z.string().max(400).default(""),
});

export const TransferSchema = z.object({
  fromPondId: z.string().uuid(),
  toPondId: z.string().uuid(),
  fromCycleId: z.string().uuid(),
  toCycleId: z.string().uuid(),
  speciesBn: z.string().min(1).max(100),
  transferDate: z.string().date(),
  fishCount: z.number().int().positive(),
  estimatedWeightKg: z.number().positive(),
  notesBn: z.string().max(400).default(""),
});

export type CreateStockingInput = z.infer<typeof CreateStockingSchema>;
export type TransferInput = z.infer<typeof TransferSchema>;
