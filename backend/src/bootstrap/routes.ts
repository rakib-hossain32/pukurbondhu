import type { Express } from "express";
import { createAdminAuditLogsRouter } from "../modules/admin/audit-logs/audit-logs.routes.js";
import { createAdminAuthRouter } from "../modules/admin/auth/admin-auth.routes.js";
import { createAdminBackupRouter } from "../modules/admin/backup/backup.routes.js";
import { createAdminBillingRouter } from "../modules/admin/billing/billing.routes.js";
import { createAdminConfigurationRouter } from "../modules/admin/configuration/configuration.routes.js";
import { createAdminContentRouter } from "../modules/admin/content/content.routes.js";
import { createAdminDashboardRouter } from "../modules/admin/dashboard/dashboard.routes.js";
import { createAdminFarmsRouter } from "../modules/admin/farms/farms.routes.js";
import { createAdminMonitoringRouter } from "../modules/admin/monitoring/monitoring.routes.js";
import { createAdminStaffRouter } from "../modules/admin/staff/staff.routes.js";
import { createAdminSubscriptionsRouter } from "../modules/admin/subscriptions/subscriptions.routes.js";
import { createAdminSupportRouter } from "../modules/admin/support/support.routes.js";
import { createAdminUsersRouter } from "../modules/admin/users/users.routes.js";
import { createAccountRouter, createMobileAuthRouter } from "../modules/auth/auth.routes.js";
import { createCultureCyclesRouter } from "../modules/culture-cycles/culture-cycles.routes.js";
import { createExpensesRouter } from "../modules/expenses/expenses.routes.js";
import { createFarmMembersRouter } from "../modules/farm-members/farm-members.routes.js";
import { createFarmsRouter } from "../modules/farms/farms.routes.js";
import { createFeedRouter } from "../modules/feed/feed.routes.js";
import { createFishHealthRouter } from "../modules/fish-health/fish-health.routes.js";
import { createGrowthRouter } from "../modules/growth/growth.routes.js";
import { createHarvestRouter } from "../modules/harvest/harvest.routes.js";
import { createInventoryRouter } from "../modules/inventory/inventory.routes.js";
import { createNotificationsRouter } from "../modules/notifications/notifications.routes.js";
import { createPaymentsRouter } from "../modules/payments/payments.routes.js";
import { createPondsRouter } from "../modules/ponds/ponds.routes.js";
import { createReportsRouter } from "../modules/reports/reports.routes.js";
import { createSalesRouter } from "../modules/sales/sales.routes.js";
import { createSpeciesRouter } from "../modules/species/species.routes.js";
import { createStockingRouter } from "../modules/stocking/stocking.routes.js";
import { createSubscriptionsRouter } from "../modules/subscriptions/subscriptions.routes.js";
import { createSyncRouter } from "../modules/sync/sync.routes.js";
import { createTasksRouter } from "../modules/tasks/tasks.routes.js";
import { createUsersRouter } from "../modules/users/users.routes.js";
import { createWaterQualityRouter } from "../modules/water-quality/water-quality.routes.js";

/** Mobile and shared ecosystem endpoints (mobile JWT + farm-scope authorization). */
export function registerMobileRoutes(app: Express): void {
  app.use("/api/v1/auth", createMobileAuthRouter());
  app.use("/api/v1/account", createAccountRouter());
  app.use("/api/v1/users", createUsersRouter());
  app.use("/api/v1/farms", createFarmsRouter());
  app.use("/api/v1/species", createSpeciesRouter());
  app.use("/api/v1/reports", createReportsRouter());
  app.use("/api/v1/notifications", createNotificationsRouter());
  app.use("/api/v1/sync", createSyncRouter());
}

/** Platform Admin endpoints (isolated admin JWT, MFA and RBAC). */
export function registerAdminRoutes(app: Express): void {
  app.use("/api/v1/admin/auth", createAdminAuthRouter());
  app.use("/api/v1/admin/dashboard", createAdminDashboardRouter());
  app.use("/api/v1/admin/users", createAdminUsersRouter());
  app.use("/api/v1/admin/farms", createAdminFarmsRouter());
  app.use("/api/v1/admin/subscriptions", createAdminSubscriptionsRouter());
  app.use("/api/v1/admin/billing", createAdminBillingRouter());
  app.use("/api/v1/admin/content", createAdminContentRouter());
  app.use("/api/v1/admin/support", createAdminSupportRouter());
  app.use("/api/v1/admin/monitoring", createAdminMonitoringRouter());
  app.use("/api/v1/admin/configuration", createAdminConfigurationRouter());
  app.use("/api/v1/admin/staff", createAdminStaffRouter());
  app.use("/api/v1/admin/audit-logs", createAdminAuditLogsRouter());
  app.use("/api/v1/admin/backup", createAdminBackupRouter());
}

/** Resource-scoped mobile routes (/farms/:farmId/..., /ponds/:pondId/..., etc.). */
export function registerResourceScopedMobileRoutes(app: Express): void {
  app.use("/api/v1", createFarmMembersRouter());
  app.use("/api/v1", createPondsRouter());
  app.use("/api/v1", createCultureCyclesRouter());
  app.use("/api/v1", createStockingRouter());
  app.use("/api/v1", createFeedRouter());
  app.use("/api/v1", createInventoryRouter());
  app.use("/api/v1", createWaterQualityRouter());
  app.use("/api/v1", createFishHealthRouter());
  app.use("/api/v1", createGrowthRouter());
  app.use("/api/v1", createExpensesRouter());
  app.use("/api/v1", createHarvestRouter());
  app.use("/api/v1", createSalesRouter());
  app.use("/api/v1", createPaymentsRouter());
  app.use("/api/v1", createTasksRouter());
  app.use("/api/v1", createSubscriptionsRouter());
}
