import { Router } from "express";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { validateQuery } from "../../../common/validation/validate.js";
import { adminMonitoringController } from "./controllers/monitoring.controller.js";
import { MonitoringOverviewQuerySchema } from "./validations/monitoring.validation.js";
export function createAdminMonitoringRouter() {
    const router = Router();
    router.get("/overview", requireAdminAuth, requireAdminPermission("admin.monitoring.read"), validateQuery(MonitoringOverviewQuerySchema), adminMonitoringController.overview);
    return router;
}
//# sourceMappingURL=monitoring.routes.js.map