import type { WriteAdminAuditParams } from "./dto/audit-logs.dto.js";
import { auditLogsService } from "./services/audit-logs.service.js";

export function writeAdminAuditLog(params: WriteAdminAuditParams): Promise<void> {
  return auditLogsService.writeAuditLog(params);
}
