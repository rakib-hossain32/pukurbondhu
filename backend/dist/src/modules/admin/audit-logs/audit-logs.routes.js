import { Router } from "express";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { validateQuery } from "../../../common/validation/validate.js";
import { auditLogsController } from "./controllers/audit-logs.controller.js";
import { ListAuditLogsQuerySchema } from "./validations/audit-logs.validation.js";
/**
 * Append-only Audit Log API. Supports read/search only — update and delete endpoints are intentionally omitted.
 */
export function createAdminAuditLogsRouter() {
    const router = Router();
    router.get("/", requireAdminAuth, requireAdminPermission("admin.audit.read"), validateQuery(ListAuditLogsQuerySchema), auditLogsController.list);
    return router;
}
//# sourceMappingURL=audit-logs.routes.js.map