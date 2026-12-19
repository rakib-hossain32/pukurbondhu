import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import { requireSupportFarmAccessGrant } from "../support/guards/admin-support-access.guard.js";
import { validateBody, validateQuery } from "../../../common/validation/validate.js";
import { adminFarmsController } from "./controllers/farms.controller.js";
import {
  CreateSupportGrantSchema,
  FarmVerificationSchema,
  ListAdminFarmsQuerySchema,
  ListFarmActivityQuerySchema,
  ReviewSupportGrantSchema,
  UpdateFarmStatusSchema,
} from "./validations/farms.validation.js";

export function createAdminFarmsRouter(): Router {
  const router = Router();

  router.get(
    "/",
    requireAdminAuth,
    requireAdminPermission("platform.farms.read"),
    validateQuery(ListAdminFarmsQuerySchema),
    adminFarmsController.list
  );

  router.get(
    "/:farmId/support-access-grants",
    requireAdminAuth,
    requireAdminPermission("platform.support.grant.read"),
    adminFarmsController.listSupportAccessGrants
  );

  router.post(
    "/:farmId/support-access-grants",
    requireAdminAuth,
    requireAdminPermission("platform.support.grant.request"),
    requireRecentAdminStepUp(),
    validateBody(CreateSupportGrantSchema),
    adminFarmsController.requestSupportAccess
  );

  router.post(
    "/:farmId/support-access-grants/:grantId/approve",
    requireAdminAuth,
    requireAdminPermission("platform.support.grant.approve"),
    requireRecentAdminStepUp(),
    validateBody(ReviewSupportGrantSchema),
    adminFarmsController.approveSupportAccess
  );

  router.post(
    "/:farmId/support-access-grants/:grantId/revoke",
    requireAdminAuth,
    requireAdminPermission("platform.support.grant.revoke"),
    requireRecentAdminStepUp(),
    validateBody(ReviewSupportGrantSchema),
    adminFarmsController.revokeSupportAccess
  );

  router.get(
    "/:farmId/support-inspect",
    requireAdminAuth,
    requireAdminPermission("platform.support.inspect"),
    requireRecentAdminStepUp(),
    requireSupportFarmAccessGrant,
    adminFarmsController.supportInspect
  );

  router.get(
    "/:farmId/activity",
    requireAdminAuth,
    requireAdminPermission("platform.farms.activity.read"),
    validateQuery(ListFarmActivityQuerySchema),
    adminFarmsController.activity
  );

  router.get(
    "/:farmId/members",
    requireAdminAuth,
    requireAdminPermission("platform.farms.members.read"),
    adminFarmsController.members
  );

  router.post(
    "/:farmId/verification",
    requireAdminAuth,
    requireAdminPermission("platform.farms.verify"),
    requireRecentAdminStepUp(),
    validateBody(FarmVerificationSchema),
    adminFarmsController.verify
  );

  router.patch(
    "/:farmId/status",
    requireAdminAuth,
    requireAdminPermission("platform.farms.status.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpdateFarmStatusSchema),
    adminFarmsController.updateStatus
  );

  router.get(
    "/:farmId",
    requireAdminAuth,
    requireAdminPermission("platform.farms.detail.read"),
    adminFarmsController.detail
  );

  return router;
}
