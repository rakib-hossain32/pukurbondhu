import { z } from "zod";

export const UpsertSpeciesSchema = z.object({
  code: z.string().min(2).max(40).toUpperCase(),
  nameBn: z.string().min(1).max(100),
  nameEn: z.string().min(1).max(100),
  scientificName: z.string().min(2).max(140),
  category: z.enum(["CARP", "CATFISH", "TILAPIA", "SMALL_INDIGENOUS", "OTHER"]),
  referencePhMin: z.number().min(0).max(14).optional(),
  referencePhMax: z.number().min(0).max(14).optional(),
  referenceDoMinMgL: z.number().min(0).max(20).optional(),
  advisoryNotesBn: z.string().max(500).default(""),
  advisorySource: z.string().min(3).max(200),
  isPublished: z.boolean().default(true),
});

export const CreateAnnouncementSchema = z.object({
  titleBn: z.string().min(2).max(160),
  titleEn: z.string().min(2).max(160),
  bodyBn: z.string().min(4).max(2000),
  bodyEn: z.string().min(4).max(2000),
  category: z.string().max(60).default("ADVISORY"),
  audienceRole: z.string().max(40).default("ALL"),
  isPublished: z.boolean().default(false),
});

export const CreateCampaignSchema = z.object({
  titleBn: z.string().min(2).max(160),
  titleEn: z.string().min(2).max(160),
  bodyBn: z.string().min(4).max(1000),
  bodyEn: z.string().min(4).max(1000),
  targetRole: z.string().max(40).default("ALL"),
  targetDistrict: z.string().max(80).optional(),
  targetPlan: z.string().max(40).optional(),
});

export type UpsertSpeciesInput = z.infer<typeof UpsertSpeciesSchema>;
export type CreateAnnouncementInput = z.infer<typeof CreateAnnouncementSchema>;
export type CreateCampaignInput = z.infer<typeof CreateCampaignSchema>;
