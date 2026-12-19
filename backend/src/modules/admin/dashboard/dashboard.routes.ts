import { Router } from "express";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { validateQuery } from "../../../common/validation/validate.js";
import { adminDashboardController } from "./controllers/dashboard.controller.js";
import { DashboardWindowQuerySchema } from "./validations/dashboard.validation.js";

export function createAdminDashboardRouter(): Router {
  const router = Router();
  router.use(requireAdminAuth);
  router.use(requireAdminPermission("admin.dashboard.read"));

  router.get(
    "/overview",
    validateQuery(DashboardWindowQuerySchema),
    adminDashboardController.overview
  );
  router.get(
    "/user-analytics",
    validateQuery(DashboardWindowQuerySchema),
    adminDashboardController.userAnalytics
  );
  router.get(
    "/farm-analytics",
    validateQuery(DashboardWindowQuerySchema),
    adminDashboardController.farmAnalytics
  );
  router.get(
    "/subscription-analytics",
    adminDashboardController.subscriptionAnalytics
  );
  router.get("/system-health", adminDashboardController.systemHealth);
  router.get(
    "/recent-activities",
    validateQuery(DashboardWindowQuerySchema),
    adminDashboardController.recentActivities
  );

  return router;
}
