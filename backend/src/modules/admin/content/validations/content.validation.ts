import { z } from "zod";

const SpeciesCategorySchema = z.enum([
  "CARP",
  "CATFISH",
  "TILAPIA",
  "SMALL_INDIGENOUS",
  "OTHER",
]);

function validateReferenceRange(
  value: {
    referencePhMin?: number | null;
    referencePhMax?: number | null;
  },
  ctx: z.RefinementCtx
): void {
  if (
    typeof value.referencePhMin === "number" &&
    typeof value.referencePhMax === "number" &&
    value.referencePhMin > value.referencePhMax
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["referencePhMin"],
      message: "referencePhMin must be less than or equal to referencePhMax",
    });
  }
}

export const UpsertSpeciesSchema = z
  .object({
    code: z.string().trim().min(2).max(40).toUpperCase(),
    nameBn: z.string().trim().min(1).max(100),
    nameEn: z.string().trim().min(1).max(100),
    scientificName: z.string().trim().min(2).max(140),
    category: SpeciesCategorySchema,
    referencePhMin: z.number().min(0).max(14).optional(),
    referencePhMax: z.number().min(0).max(14).optional(),
    referenceDoMinMgL: z.number().min(0).max(20).optional(),
    advisoryNotesBn: z.string().trim().max(500).default(""),
    advisorySource: z.string().trim().min(3).max(200),
    isPublished: z.boolean().default(true),
    changeNote: z.string().trim().max(500).optional(),
  })
  .superRefine(validateReferenceRange);

export const UpdateSpeciesSchema = z
  .object({
    nameBn: z.string().trim().min(1).max(100).optional(),
    nameEn: z.string().trim().min(1).max(100).optional(),
    scientificName: z.string().trim().min(2).max(140).optional(),
    category: SpeciesCategorySchema.optional(),
    referencePhMin: z.number().min(0).max(14).nullable().optional(),
    referencePhMax: z.number().min(0).max(14).nullable().optional(),
    referenceDoMinMgL: z.number().min(0).max(20).nullable().optional(),
    advisoryNotesBn: z.string().trim().max(500).optional(),
    advisorySource: z.string().trim().min(3).max(200).optional(),
    expectedVersion: z.number().int().positive().optional(),
    changeNote: z.string().trim().max(500).optional(),
  })
  .superRefine((value, ctx) => {
    const editableKeys = Object.keys(value).filter(
      (key) => key !== "expectedVersion" && key !== "changeNote"
    );
    if (editableKeys.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: "At least one editable field is required",
      });
    }
    validateReferenceRange(value, ctx);
  });

export const CreateAnnouncementSchema = z.object({
  titleBn: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  bodyBn: z.string().trim().min(4).max(2000),
  bodyEn: z.string().trim().min(4).max(2000),
  category: z.string().trim().min(1).max(60).default("ADVISORY"),
  audienceRole: z.string().trim().min(1).max(40).default("ALL"),
  isPublished: z.boolean().default(false),
  expiresAt: z.coerce.date().optional(),
});

export const UpdateAnnouncementSchema = z
  .object({
    titleBn: z.string().trim().min(2).max(160).optional(),
    titleEn: z.string().trim().min(2).max(160).optional(),
    bodyBn: z.string().trim().min(4).max(2000).optional(),
    bodyEn: z.string().trim().min(4).max(2000).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    audienceRole: z.string().trim().min(1).max(40).optional(),
    expiresAt: z.coerce.date().nullable().optional(),
    expectedVersion: z.number().int().positive().optional(),
    changeNote: z.string().trim().max(500).optional(),
  })
  .superRefine((value, ctx) => {
    const editableKeys = Object.keys(value).filter(
      (key) => key !== "expectedVersion" && key !== "changeNote"
    );
    if (editableKeys.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: "At least one editable field is required",
      });
    }
  });

export const ContentNoteSchema = z.object({
  note: z.string().trim().min(3).max(500).optional(),
});

export const ContentReviewSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT"]),
    note: z.string().trim().min(3).max(500).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.decision === "REJECT" && !value.note) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "A review note is required when rejecting content",
      });
    }
  });

export const ContentArchiveSchema = z.object({
  reason: z.string().trim().min(3).max(400),
});

export const CreateCampaignSchema = z.object({
  titleBn: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  bodyBn: z.string().trim().min(4).max(1000),
  bodyEn: z.string().trim().min(4).max(1000),
  targetRole: z.string().trim().min(1).max(40).default("ALL"),
  targetDistrict: z.string().trim().min(1).max(80).optional(),
  targetPlan: z.string().trim().min(1).max(40).optional(),
});

export const DispatchCampaignSchema = z.object({
  expectedAudienceHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/, "expectedAudienceHash must be a SHA-256 hex digest")
    .optional(),
});

export const ListCampaignDeliveriesQuerySchema = z.object({
  channel: z.enum(["IN_APP", "PUSH"]).optional(),
  status: z
    .enum([
      "PENDING",
      "PROCESSING",
      "DELIVERED",
      "RETRY_PENDING",
      "FAILED",
      "DEAD_LETTER",
      "NOT_CONFIGURED",
    ])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const ListContentRevisionsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type UpsertSpeciesInput = z.infer<typeof UpsertSpeciesSchema>;
export type UpdateSpeciesInput = z.infer<typeof UpdateSpeciesSchema>;
export type CreateAnnouncementInput = z.infer<
  typeof CreateAnnouncementSchema
>;
export type UpdateAnnouncementInput = z.infer<
  typeof UpdateAnnouncementSchema
>;
export type ContentNoteInput = z.infer<typeof ContentNoteSchema>;
export type ContentReviewInput = z.infer<typeof ContentReviewSchema>;
export type ContentArchiveInput = z.infer<typeof ContentArchiveSchema>;
export type CreateCampaignInput = z.infer<typeof CreateCampaignSchema>;
export type DispatchCampaignInput = z.infer<typeof DispatchCampaignSchema>;
export type ListCampaignDeliveriesQuery = z.infer<
  typeof ListCampaignDeliveriesQuerySchema
>;
export type ListContentRevisionsQuery = z.infer<
  typeof ListContentRevisionsQuerySchema
>;
