import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import { validateBody, validateQuery } from "../../../common/validation/validate.js";
import { adminUsersController } from "./controllers/users.controller.js";
import {
  DeletionDecisionSchema,
  ListAdminUsersQuerySchema,
  UpdateUserStatusSchema,
} from "./validations/users.validation.js";

export function createAdminUsersRouter(): Router {
  const router = Router();

  router.get(
    "/",
    requireAdminAuth,
    requireAdminPermission("admin.users.read"),
    validateQuery(ListAdminUsersQuerySchema),
    adminUsersController.list
  );

  router.get(
    "/deletion-requests",
    requireAdminAuth,
    requireAdminPermission("admin.users.read"),
    adminUsersController.listDeletionRequests
  );

  router.post(
    "/deletion-requests/:requestId/decision",
    requireAdminAuth,
    requireAdminPermission("admin.users.manage"),
    requireRecentAdminStepUp(),
    validateBody(DeletionDecisionSchema),
    adminUsersController.decideDeletionRequest
  );

  router.patch(
    "/:userId/status",
    requireAdminAuth,
    requireAdminPermission("admin.users.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpdateUserStatusSchema),
    adminUsersController.updateStatus
  );

  return router;
}
