import { z } from "zod";

export const ListAdminFarmsQuerySchema = z.object({
  q: z.string().trim().max(120).default(""),
  district: z.string().trim().max(80).default(""),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export const FarmVerificationSchema = z.object({
  decision: z.enum(["VERIFIED", "REJECTED"]),
  evidenceReference: z.string().trim().min(3).max(500),
  reason: z.string().trim().min(5).max(400),
});

export const UpdateFarmStatusSchema = z.object({
  status: z.enum(["ACTIVE", "ARCHIVED"]),
  reason: z.string().trim().min(5).max(300),
});

export const ListFarmActivityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const CreateSupportGrantSchema = z.object({
  targetAdminId: z.string().uuid(),
  ticketId: z.string().uuid(),
  durationMinutes: z.number().int().min(15).max(240).default(60),
  reason: z.string().trim().min(8).max(300),
});

export const ReviewSupportGrantSchema = z.object({
  reason: z.string().trim().min(8).max(300),
});

export type ListAdminFarmsQuery = z.infer<typeof ListAdminFarmsQuerySchema>;
export type FarmVerificationInput = z.infer<typeof FarmVerificationSchema>;
export type UpdateFarmStatusInput = z.infer<typeof UpdateFarmStatusSchema>;
export type ListFarmActivityQuery = z.infer<
  typeof ListFarmActivityQuerySchema
>;
export type CreateSupportGrantInput = z.infer<typeof CreateSupportGrantSchema>;
export type ReviewSupportGrantInput = z.infer<typeof ReviewSupportGrantSchema>;
