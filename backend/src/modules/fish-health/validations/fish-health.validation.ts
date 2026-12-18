import { z } from "zod";

export const MortalityLogSchema = z.object({
  recordedDate: z.string().date(),
  recordedTime: z.string().max(20).default("08:00"),
  speciesBn: z.string().min(1).max(100),
  mortalityCount: z.number().int().positive(),
  estimatedWeightKg: z.number().nonnegative().optional(),
  symptomsBn: z.string().min(1).max(300),
  fishBehaviourBn: z.string().max(300).default(""),
  actionTakenBn: z.string().max(300).default(""),
  consultedOfficer: z.boolean().default(false),
  nonDiagnosticDisclaimerAccepted: z.literal(true, {
    message: "Non-diagnostic attestation is required.",
  }),
});

export type MortalityLogInput = z.infer<typeof MortalityLogSchema>;
