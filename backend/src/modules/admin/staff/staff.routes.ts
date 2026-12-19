import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import { validateBody } from "../../../common/validation/validate.js";
import { adminStaffController } from "./controllers/staff.controller.js";
import {
  CreateStaffSchema,
  UpdateStaffRoleSchema,
  UpdateStaffStatusSchema,
} from "./validations/staff.validation.js";

export function createAdminStaffRouter(): Router {
  const router = Router();

  router.get(
    "/",
    requireAdminAuth,
    requireAdminPermission("admin.staff.manage"),
    adminStaffController.list
  );

  router.get(
    "/roles",
    requireAdminAuth,
    requireAdminPermission("admin.staff.manage"),
    adminStaffController.listRoles
  );

  router.post(
    "/",
    requireAdminAuth,
    requireAdminPermission("admin.staff.manage"),
    requireRecentAdminStepUp(),
    validateBody(CreateStaffSchema),
    adminStaffController.create
  );

  router.patch(
    "/:adminId/role",
    requireAdminAuth,
    requireAdminPermission("admin.staff.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpdateStaffRoleSchema),
    adminStaffController.updateRole
  );

  router.patch(
    "/:adminId/status",
    requireAdminAuth,
    requireAdminPermission("admin.staff.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpdateStaffStatusSchema),
    adminStaffController.updateStatus
  );

  return router;
}
