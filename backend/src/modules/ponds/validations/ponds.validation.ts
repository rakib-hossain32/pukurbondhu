import { z } from "zod";

export const CreatePondSchema = z.object({
  nameBn: z.string().min(1).max(100),
  nameEn: z.string().min(1).max(100),
  areaValue: z.number().positive(),
  areaUnit: z.enum(["DECIMAL", "ACRE", "HECTARE", "BIGHA"]).default("DECIMAL"),
  waterDepthFt: z.number().positive().optional(),
  pondTypeBn: z.string().max(80).default("মাটির পুকুর"),
  cultureSystemBn: z.string().max(80).default("আধা-নিবিড়"),
  locationBn: z.string().max(160).default(""),
});

export const UpdatePondSchema = z.object({
  nameBn: z.string().min(1).max(100).optional(),
  nameEn: z.string().min(1).max(100).optional(),
  areaValue: z.number().positive().optional(),
  areaUnit: z.enum(["DECIMAL", "ACRE", "HECTARE", "BIGHA"]).optional(),
  waterDepthFt: z.number().positive().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
  baseVersion: z.number().int().positive().optional(),
});

export const ListPondsQuerySchema = z.object({
  q: z.string().max(120).optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

export type CreatePondInput = z.infer<typeof CreatePondSchema>;
export type UpdatePondInput = z.infer<typeof UpdatePondSchema>;
export type ListPondsQuery = z.infer<typeof ListPondsQuerySchema>;
