import { z } from "zod";

export const ListAdminUsersQuerySchema = z.object({
  q: z.string().trim().max(120).default(""),
  status: z
    .enum(["ACTIVE", "SUSPENDED", "DELETION_PENDING", "DELETED"])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export const UpdateUserStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  reason: z.string().min(5, "Audit reason must be at least 5 characters").max(300),
});

export const DeletionDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "EXECUTED"]),
  reviewNote: z.string().min(5).max(400),
});

export type ListAdminUsersQuery = z.infer<typeof ListAdminUsersQuerySchema>;
export type UpdateUserStatusInput = z.infer<typeof UpdateUserStatusSchema>;
export type DeletionDecisionInput = z.infer<typeof DeletionDecisionSchema>;
