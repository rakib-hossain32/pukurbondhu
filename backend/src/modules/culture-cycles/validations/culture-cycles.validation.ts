import { z } from "zod";

export const CreateCycleSchema = z.object({
  nameBn: z.string().min(2).max(120),
  cultureMethodBn: z.string().min(2).max(100),
  speciesIds: z.array(z.string()).default([]),
  speciesBn: z.string().min(1).max(120),
  speciesEn: z.string().min(1).max(120),
  responsibleMemberId: z.string().uuid().optional(),
  startDate: z.string().date(),
  expectedEndDate: z.string().date().optional(),
  notesBn: z.string().max(400).default(""),
});

export type CreateCycleInput = z.infer<typeof CreateCycleSchema>;
