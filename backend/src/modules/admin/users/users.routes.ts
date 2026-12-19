import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import { validateBody, validateQuery } from "../../../common/validation/validate.js";
import { adminUsersController } from "./controllers/users.controller.js";
import {
  DeletionDecisionSchema,
  ListAdminUsersQuerySchema,
  ListUserActivityQuerySchema,
  RevokeUserSessionsSchema,
  UpdateUserStatusSchema,
  UserVerificationSchema,
} from "./validations/users.validation.js";

export function createAdminUsersRouter(): Router {
  const router = Router();

  router.get(
    "/",
    requireAdminAuth,
    requireAdminPermission("platform.users.read"),
    validateQuery(ListAdminUsersQuerySchema),
    adminUsersController.list
  );

  router.get(
    "/deletion-requests",
    requireAdminAuth,
    requireAdminPermission("platform.users.deletion.review"),
    adminUsersController.listDeletionRequests
  );

  router.post(
    "/deletion-requests/:requestId/decision",
    requireAdminAuth,
    requireAdminPermission("platform.users.deletion.review"),
    requireRecentAdminStepUp(),
    validateBody(DeletionDecisionSchema),
    adminUsersController.decideDeletionRequest
  );

  router.get(
    "/:userId",
    requireAdminAuth,
    requireAdminPermission("platform.users.detail.read"),
    adminUsersController.detail
  );

  router.post(
    "/:userId/verification",
    requireAdminAuth,
    requireAdminPermission("platform.users.verify"),
    requireRecentAdminStepUp(),
    validateBody(UserVerificationSchema),
    adminUsersController.verify
  );

  router.get(
    "/:userId/sessions",
    requireAdminAuth,
    requireAdminPermission("platform.users.sessions.read"),
    adminUsersController.listSessions
  );

  router.post(
    "/:userId/sessions/revoke",
    requireAdminAuth,
    requireAdminPermission("platform.users.sessions.revoke"),
    requireRecentAdminStepUp(),
    validateBody(RevokeUserSessionsSchema),
    adminUsersController.revokeSessions
  );

  router.get(
    "/:userId/activity",
    requireAdminAuth,
    requireAdminPermission("platform.users.activity.read"),
    validateQuery(ListUserActivityQuerySchema),
    adminUsersController.activity
  );

  router.patch(
    "/:userId/status",
    requireAdminAuth,
    requireAdminPermission((req) =>
      req.body?.status === "ACTIVE"
        ? "platform.users.restore"
        : "platform.users.suspend"
    ),
    requireRecentAdminStepUp(),
    validateBody(UpdateUserStatusSchema),
    adminUsersController.updateStatus
  );

  return router;
}
