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
    requireAdminPermission("platform.staff.read"),
    adminStaffController.list
  );

  router.get(
    "/roles",
    requireAdminAuth,
    requireAdminPermission("platform.staff.read"),
    adminStaffController.listRoles
  );

  router.post(
    "/",
    requireAdminAuth,
    requireAdminPermission("platform.staff.manage"),
    requireRecentAdminStepUp(),
    validateBody(CreateStaffSchema),
    adminStaffController.create
  );

  router.patch(
    "/:adminId/role",
    requireAdminAuth,
    requireAdminPermission("platform.staff.roles.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpdateStaffRoleSchema),
    adminStaffController.updateRole
  );

  router.patch(
    "/:adminId/status",
    requireAdminAuth,
    requireAdminPermission("platform.staff.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpdateStaffStatusSchema),
    adminStaffController.updateStatus
  );

  return router;
}
