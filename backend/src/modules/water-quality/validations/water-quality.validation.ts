import { z } from "zod";

export const WaterLogSchema = z.object({
  measuredAt: z.string().datetime(),
  ph: z.number().min(0).max(14).optional(),
  dissolvedOxygenMgL: z.number().min(0).max(25).optional(),
  tempCelsius: z.number().min(0).max(45).optional(),
  ammoniaMgL: z.number().min(0).max(10).optional(),
  alkalinityMgL: z.number().min(0).max(500).optional(),
  transparencyCm: z.number().min(0).max(200).optional(),
  methodBn: z.string().min(1).max(80).default("ডিজিটাল মিটার"),
  deviceBn: z.string().min(1).max(80).default("হ্যান্ডহেল্ড মিটার"),
  calibrated: z.boolean().default(true),
  notesBn: z.string().max(400).default(""),
});

export type WaterLogInput = z.infer<typeof WaterLogSchema>;
