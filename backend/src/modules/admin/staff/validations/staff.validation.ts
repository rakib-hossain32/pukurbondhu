import { z } from "zod";
import { SECURITY_EVENT_ACTIONS } from "../domain/security-events.js";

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

export const RoleCodeParamsSchema = z.object({
  roleCode: AdminRoleCodeEnum,
});

export const UpdateRolePermissionsSchema = z.object({
  permissionCodes: z
    .array(z.string().trim().min(1).max(120))
    .max(100),
  reason: z.string().trim().min(5).max(300),
});

export const ListSecurityEventsQuerySchema = z
  .object({
    action: z.enum(SECURITY_EVENT_ACTIONS).optional(),
    result: z.enum(["SUCCESS", "DENIED", "FAILURE"]).optional(),
    adminId: z.string().uuid().optional(),
    targetType: z.string().trim().max(80).default(""),
    targetId: z.string().trim().max(120).default(""),
    requestId: z.string().trim().max(120).default(""),
    reason: z.string().trim().max(200).default(""),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .superRefine((query, ctx) => {
    if (query.from && query.to) {
      const from = new Date(query.from).getTime();
      const to = new Date(query.to).getTime();
      if (Number.isFinite(from) && Number.isFinite(to) && from > to) {
        ctx.addIssue({
          code: "custom",
          path: ["to"],
          message: "The 'to' timestamp must be greater than or equal to 'from'.",
        });
      }
    }
  });

export type CreateStaffInput = z.infer<typeof CreateStaffSchema>;
export type UpdateStaffRoleInput = z.infer<typeof UpdateStaffRoleSchema>;
export type UpdateStaffStatusInput = z.infer<typeof UpdateStaffStatusSchema>;
export type RoleCodeParams = z.infer<typeof RoleCodeParamsSchema>;
export type UpdateRolePermissionsInput = z.infer<
  typeof UpdateRolePermissionsSchema
>;
export type ListSecurityEventsQuery = z.infer<
  typeof ListSecurityEventsQuerySchema
>;
