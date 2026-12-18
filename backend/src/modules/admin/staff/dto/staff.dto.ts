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
