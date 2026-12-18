import { z } from "zod";

export const AdminRoleCodeEnum = z.enum([
  "SUPER_ADMIN",
  "OPERATIONS_ADMIN",
  "SUPPORT_AGENT",
  "CONTENT_MANAGER",
  "FINANCE_ADMIN",
]);

export const CreateStaffSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(2).max(100),
  password: z.string().min(12, "Admin password must be at least 12 characters."),
  roleCode: AdminRoleCodeEnum,
  reason: z.string().min(4).max(300),
});

export const UpdateStaffRoleSchema = z.object({
  roleCode: AdminRoleCodeEnum,
  reason: z.string().min(4).max(300),
});

export const UpdateStaffStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  reason: z.string().min(4).max(300),
});

export type CreateStaffInput = z.infer<typeof CreateStaffSchema>;
export type UpdateStaffRoleInput = z.infer<typeof UpdateStaffRoleSchema>;
export type UpdateStaffStatusInput = z.infer<typeof UpdateStaffStatusSchema>;
