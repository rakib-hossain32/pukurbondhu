export interface AdminUserSummaryDto {
  id: string;
  maskedPhone: string;
  displayNameBn: string;
  displayNameEn: string;
  locale: string;
  activeRole: string;
  status: string;
  lastActiveAt: Date | null;
  createdAt: Date;
  ownedFarmCount: number;
  membershipCount: number;
}

export interface AdminUserStatusDto {
  id: string;
  maskedPhone: string;
  displayNameBn: string;
  status: string;
}

export interface AdminDeletionRequestDto {
  id: string;
  userId: string;
  reason: string;
  status: string;
  requestedAt: Date;
  scheduledEraseAt: Date | null;
  reviewedByAdminId: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  executedAt: Date | null;
  user: {
    id: string;
    displayNameBn: string;
    displayNameEn: string;
    status: string;
    maskedPhone: string;
  };
}

export interface AdminVerificationDto {
  id: string;
  targetType: "USER" | "FARM";
  targetId: string;
  decision: "VERIFIED" | "REJECTED";
  evidenceReference: string;
  reason: string;
  verifiedAt: Date;
  verifiedBy: {
    id: string;
    displayName: string;
    roleCode: string;
  } | null;
}

export interface AdminUserFarmLinkDto {
  id: string;
  nameBn: string;
  nameEn: string;
  districtBn: string;
  upazilaBn: string;
  status: string;
  relationship: "OWNER" | "MEMBER";
  role: string;
}

export interface AdminUserDetailDto {
  id: string;
  maskedPhone: string;
  displayNameBn: string;
  displayNameEn: string;
  locale: string;
  activeRole: string;
  status: string;
  suspendedAt: Date | null;
  suspendedReason?: string | null;
  lastActiveAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  ownedFarmCount: number;
  membershipCount: number;
  activeSessionCount: number;
  verification: AdminVerificationDto | null;
  farms?: AdminUserFarmLinkDto[];
  latestDeletionRequest?: {
    id: string;
    status: string;
    requestedAt: Date;
    scheduledEraseAt: Date | null;
    reviewedAt: Date | null;
    executedAt: Date | null;
  } | null;
}

export interface AdminUserSessionDto {
  id: string;
  deviceId: string;
  status: "ACTIVE" | "REVOKED" | "EXPIRED";
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface AdminUserSessionsRevocationDto {
  revokedCount: number;
  scope: "SINGLE" | "ALL_ACTIVE";
  sessionId: string | null;
}

export interface AdminUserActivityDto {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  result: string;
  createdAt: Date;
  admin: {
    id: string;
    displayName: string;
    roleCode: string;
  } | null;
  beforeJson?: unknown;
  afterJson?: unknown;
}
