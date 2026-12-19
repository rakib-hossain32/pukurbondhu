import type { AdminAuditLog } from "../../../../../generated/prisma/client.js";
import {
  redactSensitiveText,
  redactSensitiveValue,
} from "../../../../common/security/redact-text.js";
import type { AdminAuditLogDto } from "../dto/audit-logs.dto.js";

const AUDIT_REASON_MAX_LENGTH = 500;

export function toAdminAuditLogDto(
  record: AdminAuditLog & {
    admin: {
      id: string;
      displayName: string;
      role: { code: string };
    } | null;
  },
  options: { includeDetails?: boolean } = {}
): AdminAuditLogDto {
  const includeDetails = options.includeDetails ?? false;
  return {
    id: record.id,
    adminId: record.adminId,
    action: record.action,
    targetType: record.targetType,
    targetId: record.targetId,
    reason: redactSensitiveText(record.reason, AUDIT_REASON_MAX_LENGTH) ?? "",
    requestId: record.requestId,
    ipHash: record.ipHash,
    ...(includeDetails
      ? {
          beforeJson: redactSensitiveValue(record.beforeJson ?? null),
          afterJson: redactSensitiveValue(record.afterJson ?? null),
        }
      : {}),
    result: record.result,
    createdAt: record.createdAt,
    admin: record.admin,
  };
}
