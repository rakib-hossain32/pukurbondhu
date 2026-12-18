import { Router } from "express";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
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
    validateBody(UpdateSubscriptionSchema),
    adminSubscriptionsController.update
  );

  return router;
}
