import { z } from "zod";

export const CreateHarvestSchema = z.object({
  harvestType: z.enum(["PARTIAL", "FINAL"]),
  harvestDate: z.string().date(),
  speciesBn: z.string().min(1).max(100),
  fishCount: z.number().int().positive(),
  totalWeightKg: z.number().positive(),
  pricePerKg: z.number().nonnegative(),
  notesBn: z.string().max(400).default(""),
  closeCycle: z.boolean().default(false),
});

export type CreateHarvestInput = z.infer<typeof CreateHarvestSchema>;
