import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { validateQuery } from "../../../common/validation/validate.js";
import { adminDashboardController } from "./controllers/dashboard.controller.js";
import { DashboardWindowQuerySchema } from "./validations/dashboard.validation.js";

export function createAdminDashboardRouter(): Router {
  const router = Router();
  router.use(requireAdminAuth);

  router.get(
    "/overview",
    requireAdminPermission("platform.dashboard.read"),
    validateQuery(DashboardWindowQuerySchema),
    adminDashboardController.overview
  );
  router.get(
    "/user-analytics",
    requireAdminPermission("platform.users.read"),
    validateQuery(DashboardWindowQuerySchema),
    adminDashboardController.userAnalytics
  );
  router.get(
    "/farm-analytics",
    requireAdminPermission("platform.farms.read"),
    validateQuery(DashboardWindowQuerySchema),
    adminDashboardController.farmAnalytics
  );
  router.get(
    "/subscription-analytics",
    requireAdminPermission("platform.billing.analytics.read"),
    adminDashboardController.subscriptionAnalytics
  );
  router.get(
    "/system-health",
    requireAdminPermission("platform.monitoring.read"),
    adminDashboardController.systemHealth
  );
  router.get(
    "/recent-activities",
    requireAdminPermission("platform.audit.read"),
    validateQuery(DashboardWindowQuerySchema),
    adminDashboardController.recentActivities
  );

  return router;
}
