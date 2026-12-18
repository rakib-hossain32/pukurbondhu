import type { AdminAuditLog } from "../../../../../generated/prisma/client.js";
import type { AdminAuditLogDto } from "../dto/audit-logs.dto.js";

export function toAdminAuditLogDto(
  record: AdminAuditLog & {
    admin: {
      id: string;
      displayName: string;
      role: { code: string };
    } | null;
  }
): AdminAuditLogDto {
  return {
    id: record.id,
    adminId: record.adminId,
    action: record.action,
    targetType: record.targetType,
    targetId: record.targetId,
    reason: record.reason,
    requestId: record.requestId,
    ipHash: record.ipHash,
    beforeJson: record.beforeJson,
    afterJson: record.afterJson,
    result: record.result,
    createdAt: record.createdAt,
    admin: record.admin,
  };
}
