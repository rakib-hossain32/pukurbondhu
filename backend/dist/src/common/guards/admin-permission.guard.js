import { AuditResult } from "../../../generated/prisma/client.js";
import { writeAdminAuditLog } from "../../modules/admin/audit-logs/audit-writer.js";
import { ForbiddenError, UnauthorizedError } from "../errors/app-error.js";
export function requireAdminPermission(permissionCode) {
    return async (req, _res, next) => {
        try {
            if (!req.adminUser) {
                throw new UnauthorizedError("Admin session missing.");
            }
            if (!req.adminUser.permissions.has(permissionCode)) {
                await writeAdminAuditLog({
                    adminId: req.adminUser.id,
                    action: "PERMISSION_ESCALATION_ATTEMPT",
                    targetType: "permission",
                    targetId: permissionCode,
                    reason: `Attempted restricted endpoint ${req.method} ${req.originalUrl}`,
                    requestId: req.requestId,
                    ip: req.ip,
                    result: AuditResult.DENIED,
                });
                throw new ForbiddenError(`Missing required permission: ${permissionCode}`, "ADMIN_PERMISSION_DENIED");
            }
            next();
        }
        catch (err) {
            next(err);
        }
    };
}
//# sourceMappingURL=admin-permission.guard.js.map