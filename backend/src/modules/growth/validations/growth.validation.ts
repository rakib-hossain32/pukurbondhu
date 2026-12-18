import { z } from "zod";

export const GrowthSampleSchema = z.object({
  sampleDate: z.string().date(),
  sampleCount: z.number().int().positive(),
  totalSampleWeightKg: z.number().positive(),
  measurementMethodBn: z.string().max(100).default("জাল টেনে নমুনা ওজন"),
  notesBn: z.string().max(400).default(""),
});

export type GrowthSampleInput = z.infer<typeof GrowthSampleSchema>;
