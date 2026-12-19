import { auditLogsService } from "./services/audit-logs.service.js";
export function writeAdminAuditLog(params) {
    return auditLogsService.writeAuditLog(params);
}
//# sourceMappingURL=audit-writer.js.map