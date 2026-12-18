import { z } from "zod";

export const CreateFarmSchema = z.object({
  nameBn: z.string().min(2).max(120),
  nameEn: z.string().min(2).max(120),
  districtBn: z.string().min(2).max(80),
  upazilaBn: z.string().min(2).max(80),
  addressBn: z.string().max(240).default(""),
  farmTypeBn: z.string().max(100).default("বাণিজ্যিক মিশ্র চাষ"),
  clientMutationId: z.string().min(4).max(100).optional(),
});

export const UpdateFarmSchema = z.object({
  nameBn: z.string().min(2).max(120).optional(),
  nameEn: z.string().min(2).max(120).optional(),
  districtBn: z.string().min(2).max(80).optional(),
  upazilaBn: z.string().min(2).max(80).optional(),
  addressBn: z.string().max(240).optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
  baseVersion: z.number().int().positive().optional(),
});

export type CreateFarmInput = z.infer<typeof CreateFarmSchema>;
export type UpdateFarmInput = z.infer<typeof UpdateFarmSchema>;
