import type { AuditResult } from "../../../../../generated/prisma/client.js";

export interface StaffAccountListDto {
  id: string;
  email: string;
  displayName: string;
  status: string;
  lastLoginAt: Date | null;
  createdAt: Date;
  role: { code: string; name: string; requiresMfa: boolean };
  mfa: { isEnabled: boolean; verifiedAt: Date | null } | null;
}

export interface StaffAccountDetailDto {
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
    permissions: string[];
  };
  mfa: { isEnabled: boolean; verifiedAt: Date | null } | null;
  activeSessionCount: number;
}

export interface StaffAccountSummaryDto {
  id: string;
  email: string;
  displayName?: string;
  status?: string;
  role?: { code: string; name: string };
}

export interface AdminRoleSummaryDto {
  code: string;
  name: string;
  description: string;
  requiresMfa: boolean;
  permissions: string[];
}

export interface AdminPermissionDto {
  code: string;
  module: string;
  description: string;
}

export interface StaffSecurityEventDto {
  id: string;
  adminId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  requestId: string;
  ipHash: string;
  result: AuditResult;
  createdAt: Date;
  admin: {
    id: string;
    displayName: string;
    role: { code: string };
  } | null;
  beforeJson?: unknown;
  afterJson?: unknown;
}
