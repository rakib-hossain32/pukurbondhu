import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import { validateBody } from "../../../common/validation/validate.js";
import { adminSubscriptionsController } from "./controllers/subscriptions.controller.js";
import { UpdateSubscriptionSchema } from "./validations/subscriptions.validation.js";

export function createAdminSubscriptionsRouter(): Router {
  const router = Router();

  router.get(
    "/",
    requireAdminAuth,
    requireAdminPermission("admin.subscriptions.read"),
    adminSubscriptionsController.list
  );

  router.patch(
    "/:farmId",
    requireAdminAuth,
    requireAdminPermission("admin.subscriptions.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpdateSubscriptionSchema),
    adminSubscriptionsController.update
  );

  return router;
}
