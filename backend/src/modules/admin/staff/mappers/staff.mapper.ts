import type {
  AdminRoleSummaryDto,
  StaffAccountListDto,
} from "../dto/staff.dto.js";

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
    permissions: role.permissions.map((p) => p.permission.code),
  };
}
