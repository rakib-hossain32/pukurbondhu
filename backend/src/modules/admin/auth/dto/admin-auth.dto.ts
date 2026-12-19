export interface AdminProfileDto {
  id: string;
  email: string;
  displayName: string;
  roleCode: string;
  requiresMfa: boolean;
  mfaVerified?: boolean;
  permissions: string[];
}

export interface AdminSessionSummaryDto {
  id: string;
  mfaVerified: boolean;
  stepUpVerifiedAt: Date | null;
  userAgent: string;
  expiresAt: Date;
  revokedAt: Date | null;
  revocationReason: string | null;
  createdAt: Date;
}
