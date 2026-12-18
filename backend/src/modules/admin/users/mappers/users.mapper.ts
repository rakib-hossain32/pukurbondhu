import type { AccountDeletionRequest } from "../../../../../generated/prisma/client.js";
import { maskPhoneNumber } from "../../../../common/middleware/redact-sensitive.js";
import type {
  AdminDeletionRequestDto,
  AdminUserStatusDto,
  AdminUserSummaryDto,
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
