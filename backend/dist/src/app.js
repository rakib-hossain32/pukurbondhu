import cors from "cors";
import express from "express";
import helmet from "helmet";
import { errorHandlerMiddleware } from "./common/middleware/error-handler.js";
import { apiGeneralRateLimiter } from "./common/middleware/rate-limiter.js";
import { requestContextMiddleware } from "./common/middleware/request-context.js";
import { env } from "./config/env.js";
import { createAccountRouter, createMobileAuthRouter } from "./modules/auth/auth.routes.js";
import { createCultureCyclesRouter } from "./modules/culture-cycles/culture-cycles.routes.js";
import { createExpensesRouter } from "./modules/expenses/expenses.routes.js";
import { createFarmMembersRouter } from "./modules/farm-members/farm-members.routes.js";
import { createFarmsRouter } from "./modules/farms/farms.routes.js";
import { createFeedRouter } from "./modules/feed/feed.routes.js";
import { createFishHealthRouter } from "./modules/fish-health/fish-health.routes.js";
import { createGrowthRouter } from "./modules/growth/growth.routes.js";
import { createHarvestRouter } from "./modules/harvest/harvest.routes.js";
import { createInventoryRouter } from "./modules/inventory/inventory.routes.js";
import { createNotificationsRouter } from "./modules/notifications/notifications.routes.js";
import { createPaymentsRouter } from "./modules/payments/payments.routes.js";
import { createPondsRouter } from "./modules/ponds/ponds.routes.js";
import { createReportsRouter } from "./modules/reports/reports.routes.js";
import { createSalesRouter } from "./modules/sales/sales.routes.js";
import { createSpeciesRouter } from "./modules/species/species.routes.js";
import { createStockingRouter } from "./modules/stocking/stocking.routes.js";
import { createSubscriptionsRouter } from "./modules/subscriptions/subscriptions.routes.js";
import { createSyncRouter } from "./modules/sync/sync.routes.js";
import { createTasksRouter } from "./modules/tasks/tasks.routes.js";
import { createUsersRouter } from "./modules/users/users.routes.js";
import { createWaterQualityRouter } from "./modules/water-quality/water-quality.routes.js";
import { createAdminAuditLogsRouter } from "./modules/admin/audit-logs/audit-logs.routes.js";
import { createAdminAuthRouter } from "./modules/admin/auth/admin-auth.routes.js";
import { createAdminBackupRouter } from "./modules/admin/backup/backup.routes.js";
import { createAdminConfigurationRouter } from "./modules/admin/configuration/configuration.routes.js";
import { createAdminContentRouter } from "./modules/admin/content/content.routes.js";
import { createAdminDashboardRouter } from "./modules/admin/dashboard/dashboard.routes.js";
import { createAdminFarmsRouter } from "./modules/admin/farms/farms.routes.js";
import { createAdminMonitoringRouter } from "./modules/admin/monitoring/monitoring.routes.js";
import { createAdminStaffRouter } from "./modules/admin/staff/staff.routes.js";
import { createAdminSubscriptionsRouter } from "./modules/admin/subscriptions/subscriptions.routes.js";
import { createAdminSupportRouter } from "./modules/admin/support/support.routes.js";
import { createAdminUsersRouter } from "./modules/admin/users/users.routes.js";
export function createApp() {
    const app = express();
    app.disable("x-powered-by");
    app.use(helmet());
    app.use(cors({
        origin: (origin, cb) => {
            if (!origin || env.corsAllowedOrigins.includes(origin)) {
                cb(null, true);
            }
            else {
                cb(new Error("Origin not allowed by CORS policy"));
            }
        },
        credentials: true,
    }));
    app.use(express.json({ limit: "1mb" }));
    app.use(requestContextMiddleware);
    app.get("/api/v1/health", (req, res) => {
        res.status(200).json({
            status: "ok",
            service: "pukurbondhu-backend",
            timezone: env.appTimezone,
            requestId: req.requestId,
        });
    });
    app.use("/api/v1", apiGeneralRateLimiter);
    // Mobile & Shared Ecosystem Endpoints
    app.use("/api/v1/auth", createMobileAuthRouter());
    app.use("/api/v1/account", createAccountRouter());
    app.use("/api/v1/users", createUsersRouter());
    app.use("/api/v1/farms", createFarmsRouter());
    app.use("/api/v1/species", createSpeciesRouter());
    app.use("/api/v1/reports", createReportsRouter());
    app.use("/api/v1/notifications", createNotificationsRouter());
    app.use("/api/v1/sync", createSyncRouter());
    // Dedicated Admin Console APIs (Strictly Isolated Auth, MFA & RBAC)
    app.use("/api/v1/admin/auth", createAdminAuthRouter());
    app.use("/api/v1/admin/dashboard", createAdminDashboardRouter());
    app.use("/api/v1/admin/users", createAdminUsersRouter());
    app.use("/api/v1/admin/farms", createAdminFarmsRouter());
    app.use("/api/v1/admin/subscriptions", createAdminSubscriptionsRouter());
    app.use("/api/v1/admin/content", createAdminContentRouter());
    app.use("/api/v1/admin/support", createAdminSupportRouter());
    app.use("/api/v1/admin/monitoring", createAdminMonitoringRouter());
    app.use("/api/v1/admin/configuration", createAdminConfigurationRouter());
    app.use("/api/v1/admin/staff", createAdminStaffRouter());
    app.use("/api/v1/admin/audit-logs", createAdminAuditLogsRouter());
    app.use("/api/v1/admin/backup", createAdminBackupRouter());
    // Resource-scoped Mobile Routes (/api/v1/farms/:farmId/..., /ponds/:pondId/..., /cycles/:cycleId/...)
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
    app.use((req, res) => {
        res.status(404).json({
            code: "ROUTE_NOT_FOUND",
            message: "Route not found",
            requestId: req.requestId,
        });
    });
    app.use(errorHandlerMiddleware);
    return app;
}
//# sourceMappingURL=app.js.map