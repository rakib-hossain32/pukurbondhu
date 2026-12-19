import type { AdminProfileDto, AdminSessionSummaryDto } from "../dto/admin-auth.dto.js";

export function toSanitizedAdminProfileDto(admin: {
  id: string;
  email: string;
  displayName: string;
  role: {
    code: string;
    requiresMfa: boolean;
    permissions?: Array<{ permission: { code: string } }>;
  };
}): AdminProfileDto {
  return {
    id: admin.id,
    email: admin.email,
    displayName: admin.displayName,
    roleCode: admin.role.code,
    requiresMfa: admin.role.requiresMfa,
    permissions: admin.role.permissions?.map((rp) => rp.permission.code) ?? [],
  };
}

export function toAdminSessionSummaryDto(session: {
  id: string;
  mfaVerified: boolean;
  stepUpVerifiedAt?: Date | null;
  userAgent: string;
  expiresAt: Date;
  revokedAt: Date | null;
  revocationReason: string | null;
  createdAt: Date;
}): AdminSessionSummaryDto {
  return {
    id: session.id,
    mfaVerified: session.mfaVerified,
    stepUpVerifiedAt: session.stepUpVerifiedAt ?? null,
    userAgent: session.userAgent,
    expiresAt: session.expiresAt,
    revokedAt: session.revokedAt,
    revocationReason: session.revocationReason,
    createdAt: session.createdAt,
  };
}
