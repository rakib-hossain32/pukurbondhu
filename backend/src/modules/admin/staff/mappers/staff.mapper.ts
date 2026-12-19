import type { AdminAuditLog } from "../../../../../generated/prisma/client.js";
import {
  redactSensitiveText,
  redactSensitiveValue,
} from "../../../../common/security/redact-text.js";
import type {
  AdminPermissionDto,
  AdminRoleSummaryDto,
  StaffAccountDetailDto,
  StaffAccountListDto,
  StaffSecurityEventDto,
} from "../dto/staff.dto.js";

const AUDIT_REASON_MAX_LENGTH = 500;

export function toStaffAccountListDto(row: StaffAccountListDto): StaffAccountListDto {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    status: row.status,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
    role: {
      code: row.role.code,
      name: row.role.name,
      requiresMfa: row.role.requiresMfa,
    },
    mfa: row.mfa
      ? { isEnabled: row.mfa.isEnabled, verifiedAt: row.mfa.verifiedAt }
      : null,
  };
}

export function toAdminRoleSummaryDto(role: {
  code: string;
  name: string;
  description: string;
  requiresMfa: boolean;
  permissions: Array<{ permission: { code: string } }>;
}): AdminRoleSummaryDto {
  return {
    code: role.code,
    name: role.name,
    description: role.description,
    requiresMfa: role.requiresMfa,
    permissions: role.permissions
      .map((p) => p.permission.code)
      .sort((left, right) => left.localeCompare(right)),
  };
}

export function toStaffAccountDetailDto(
  row: {
    id: string;
    email: string;
    displayName: string;
    status: string;
    lastLoginAt: Date | null;
    lockedUntil: Date | null;
    createdAt: Date;
    updatedAt: Date;
    role: {
      code: string;
      name: string;
      requiresMfa: boolean;
      permissions: Array<{ permission: { code: string } }>;
    };
    mfa: { isEnabled: boolean; verifiedAt: Date | null } | null;
  },
  activeSessionCount: number
): StaffAccountDetailDto {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    status: row.status,
    lastLoginAt: row.lastLoginAt,
    lockedUntil: row.lockedUntil,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    role: {
      code: row.role.code,
      name: row.role.name,
      requiresMfa: row.role.requiresMfa,
      permissions: row.role.permissions
        .map((permission) => permission.permission.code)
        .sort((left, right) => left.localeCompare(right)),
    },
    mfa: row.mfa
      ? { isEnabled: row.mfa.isEnabled, verifiedAt: row.mfa.verifiedAt }
      : null,
    activeSessionCount,
  };
}

export function toAdminPermissionDto(permission: {
  code: string;
  module: string;
  description: string;
}): AdminPermissionDto {
  return {
    code: permission.code,
    module: permission.module,
    description: permission.description,
  };
}

export function toStaffSecurityEventDto(
  record: AdminAuditLog & {
    admin: {
      id: string;
      displayName: string;
      role: { code: string };
    } | null;
  },
  options: { includeDetails?: boolean } = {}
): StaffSecurityEventDto {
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
    result: record.result,
    createdAt: record.createdAt,
    admin: record.admin,
    ...(includeDetails
      ? {
          beforeJson: redactSensitiveValue(record.beforeJson ?? null),
          afterJson: redactSensitiveValue(record.afterJson ?? null),
        }
      : {}),
  };
}
