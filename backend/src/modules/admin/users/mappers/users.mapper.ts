import type {
  AccountDeletionRequest,
  PlatformVerificationRecord,
} from "../../../../../generated/prisma/client.js";
import {
  maskPhoneNumber,
} from "../../../../common/middleware/redact-sensitive.js";
import {
  redactSensitiveText,
  redactSensitiveValue,
} from "../../../../common/security/redact-text.js";
import type {
  AdminDeletionRequestDto,
  AdminUserActivityDto,
  AdminUserDetailDto,
  AdminUserFarmLinkDto,
  AdminUserSessionDto,
  AdminUserStatusDto,
  AdminUserSummaryDto,
  AdminVerificationDto,
} from "../dto/users.dto.js";

export function toAdminUserSummaryDto(u: {
  id: string;
  phone: string;
  displayNameBn: string;
  displayNameEn: string;
  locale: string;
  activeRole: string;
  status: string;
  lastActiveAt: Date | null;
  createdAt: Date;
  _count: { ownedFarms: number; memberships: number };
}): AdminUserSummaryDto {
  return {
    id: u.id,
    maskedPhone: maskPhoneNumber(u.phone),
    displayNameBn: u.displayNameBn,
    displayNameEn: u.displayNameEn,
    locale: u.locale,
    activeRole: u.activeRole,
    status: u.status,
    lastActiveAt: u.lastActiveAt,
    createdAt: u.createdAt,
    ownedFarmCount: u._count.ownedFarms,
    membershipCount: u._count.memberships,
  };
}

export function toAdminUserStatusDto(u: {
  id: string;
  phone: string;
  displayNameBn: string;
  status: string;
}): AdminUserStatusDto {
  return {
    id: u.id,
    maskedPhone: maskPhoneNumber(u.phone),
    displayNameBn: u.displayNameBn,
    status: u.status,
  };
}

interface UserFarmLinkSource {
  id: string;
  nameBn: string;
  nameEn: string;
  districtBn: string;
  upazilaBn: string;
  status: string;
}

export function toAdminUserDetailDto(
  source: {
    user: {
      id: string;
      phone: string;
      displayNameBn: string;
      displayNameEn: string;
      locale: string;
      activeRole: string;
      status: string;
      suspendedAt: Date | null;
      suspendedReason: string | null;
      lastActiveAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      _count: { ownedFarms: number; memberships: number };
      ownedFarms: UserFarmLinkSource[];
      memberships: Array<{ role: string; farm: UserFarmLinkSource }>;
    };
    activeSessionCount: number;
    latestVerification: Parameters<typeof toAdminVerificationDto>[0] | null;
    latestDeletionRequest: {
      id: string;
      status: string;
      requestedAt: Date;
      scheduledEraseAt: Date | null;
      reviewedAt: Date | null;
      executedAt: Date | null;
    } | null;
  },
  options: {
    includeSuspendedReason: boolean;
    includeFarms: boolean;
    includeDeletionRequest: boolean;
  }
): AdminUserDetailDto {
  const { user } = source;
  const farmLinks = new Map<string, AdminUserFarmLinkDto>();
  for (const farm of user.ownedFarms) {
    farmLinks.set(farm.id, {
      ...farm,
      relationship: "OWNER",
      role: "OWNER",
    });
  }
  for (const membership of user.memberships) {
    if (!farmLinks.has(membership.farm.id)) {
      farmLinks.set(membership.farm.id, {
        ...membership.farm,
        relationship: "MEMBER",
        role: membership.role,
      });
    }
  }

  return {
    id: user.id,
    maskedPhone: maskPhoneNumber(user.phone),
    displayNameBn: user.displayNameBn,
    displayNameEn: user.displayNameEn,
    locale: user.locale,
    activeRole: user.activeRole,
    status: user.status,
    suspendedAt: user.suspendedAt,
    ...(options.includeSuspendedReason
      ? { suspendedReason: user.suspendedReason }
      : {}),
    lastActiveAt: user.lastActiveAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    ownedFarmCount: user._count.ownedFarms,
    membershipCount: user._count.memberships,
    activeSessionCount: source.activeSessionCount,
    verification: source.latestVerification
      ? toAdminVerificationDto(source.latestVerification)
      : null,
    ...(options.includeFarms ? { farms: [...farmLinks.values()] } : {}),
    ...(options.includeDeletionRequest
      ? { latestDeletionRequest: source.latestDeletionRequest }
      : {}),
  };
}

export function toAdminDeletionRequestDto(
  r: AccountDeletionRequest & {
    user: {
      id: string;
      phone: string;
      displayNameBn: string;
      displayNameEn: string;
      status: string;
    };
  }
): AdminDeletionRequestDto {
  return {
    id: r.id,
    userId: r.userId,
    reason: r.reason,
    status: r.status,
    requestedAt: r.requestedAt,
    scheduledEraseAt: r.scheduledEraseAt,
    reviewedByAdminId: r.reviewedByAdminId,
    reviewedAt: r.reviewedAt,
    reviewNote: r.reviewNote,
    executedAt: r.executedAt,
    user: {
      id: r.user.id,
      displayNameBn: r.user.displayNameBn,
      displayNameEn: r.user.displayNameEn,
      status: r.user.status,
      maskedPhone: maskPhoneNumber(r.user.phone),
    },
  };
}

export function toAdminVerificationDto(
  record: PlatformVerificationRecord & {
    verifiedByAdmin: {
      id: string;
      displayName: string;
      role: { code: string };
    } | null;
  }
): AdminVerificationDto {
  return {
    id: record.id,
    targetType: record.targetType,
    targetId: record.targetId,
    decision: record.decision,
    evidenceReference: record.evidenceReference,
    reason: record.reason,
    verifiedAt: record.createdAt,
    verifiedBy: record.verifiedByAdmin
      ? {
          id: record.verifiedByAdmin.id,
          displayName: record.verifiedByAdmin.displayName,
          roleCode: record.verifiedByAdmin.role.code,
        }
      : null,
  };
}

export function toAdminUserSessionDto(
  session: {
    id: string;
    deviceId: string;
    expiresAt: Date;
    revokedAt: Date | null;
    lastSeenAt: Date;
    createdAt: Date;
  },
  now = new Date()
): AdminUserSessionDto {
  const status =
    session.revokedAt !== null
      ? "REVOKED"
      : session.expiresAt <= now
        ? "EXPIRED"
        : "ACTIVE";
  return {
    id: session.id,
    deviceId: session.deviceId,
    status,
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt,
    expiresAt: session.expiresAt,
    revokedAt: session.revokedAt,
  };
}

export function toAdminUserActivityDto(
  log: {
    id: string;
    action: string;
    targetType: string;
    targetId: string;
    reason: string;
    result: string;
    createdAt: Date;
    beforeJson: unknown;
    afterJson: unknown;
    admin: {
      id: string;
      displayName: string;
      role: { code: string };
    } | null;
  },
  options: { includeDetails?: boolean } = {}
): AdminUserActivityDto {
  return {
    id: log.id,
    action: log.action,
    targetType: log.targetType,
    targetId: log.targetId,
    reason: redactSensitiveText(log.reason) ?? "",
    result: log.result,
    createdAt: log.createdAt,
    admin: log.admin
      ? {
          id: log.admin.id,
          displayName: log.admin.displayName,
          roleCode: log.admin.role.code,
        }
      : null,
    ...(options.includeDetails
      ? {
          beforeJson: redactSensitiveValue(log.beforeJson ?? null),
          afterJson: redactSensitiveValue(log.afterJson ?? null),
        }
      : {}),
  };
}
