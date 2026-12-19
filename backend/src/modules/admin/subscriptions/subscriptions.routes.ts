import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import {
  validateBody,
  validateQuery,
} from "../../../common/validation/validate.js";
import { adminSubscriptionsController } from "./controllers/subscriptions.controller.js";
import {
  ListSubscriptionsQuerySchema,
  SubscriptionEventsQuerySchema,
  UpdateSubscriptionSchema,
} from "./validations/subscriptions.validation.js";

export function createAdminSubscriptionsRouter(): Router {
  const router = Router();

  router.get(
    "/",
    requireAdminAuth,
    requireAdminPermission("platform.subscriptions.read"),
    validateQuery(ListSubscriptionsQuerySchema),
    adminSubscriptionsController.list
  );

  router.get(
    "/:farmId/events",
    requireAdminAuth,
    requireAdminPermission("platform.subscriptions.read"),
    validateQuery(SubscriptionEventsQuerySchema),
    adminSubscriptionsController.events
  );

  router.get(
    "/:farmId",
    requireAdminAuth,
    requireAdminPermission("platform.subscriptions.read"),
    adminSubscriptionsController.detail
  );

  router.patch(
    "/:farmId",
    requireAdminAuth,
    requireAdminPermission("platform.subscriptions.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpdateSubscriptionSchema),
    adminSubscriptionsController.update
  );

  return router;
}
