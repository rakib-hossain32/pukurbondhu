import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import { requireSupportFarmAccessGrant } from "../support/guards/admin-support-access.guard.js";
import { validateBody, validateQuery } from "../../../common/validation/validate.js";
import { adminFarmsController } from "./controllers/farms.controller.js";
import {
  CreateSupportGrantSchema,
  ListAdminFarmsQuerySchema,
} from "./validations/farms.validation.js";

export function createAdminFarmsRouter(): Router {
  const router = Router();

  router.get(
    "/",
    requireAdminAuth,
    requireAdminPermission("admin.farms.read"),
    validateQuery(ListAdminFarmsQuerySchema),
    adminFarmsController.list
  );

  router.post(
    "/:farmId/support-access-grants",
    requireAdminAuth,
    requireAdminPermission("admin.support.manage"),
    requireRecentAdminStepUp(),
    validateBody(CreateSupportGrantSchema),
    adminFarmsController.grantSupportAccess
  );

  router.get(
    "/:farmId/support-inspect",
    requireAdminAuth,
    requireAdminPermission("admin.farms.support_inspect"),
    requireSupportFarmAccessGrant,
    adminFarmsController.supportInspect
  );

  return router;
}
