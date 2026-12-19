import {
  maskPhoneNumber,
} from "../../../../common/middleware/redact-sensitive.js";
import {
  redactSensitiveText,
  redactSensitiveValue,
} from "../../../../common/security/redact-text.js";
import type {
  AdminFarmActivityDto,
  AdminFarmDetailDto,
  AdminFarmMembersDto,
  AdminFarmMembershipDto,
  AdminFarmOwnerDto,
  AdminFarmStatusDto,
  AdminFarmVerificationDto,
} from "../dto/farms.dto.js";

export function toAdminFarmOwnerDto(owner: {
  id: string;
  displayNameBn: string;
  displayNameEn: string;
  phone: string;
  status: string;
}): AdminFarmOwnerDto {
  return {
    id: owner.id,
    displayNameBn: owner.displayNameBn,
    displayNameEn: owner.displayNameEn,
    maskedPhone: maskPhoneNumber(owner.phone),
    status: owner.status,
  };
}

export function toAdminFarmVerificationDto(record: {
  id: string;
  targetType: string;
  targetId: string;
  decision: string;
  evidenceReference: string;
  reason: string;
  createdAt: Date;
  verifiedByAdmin: {
    id: string;
    displayName: string;
    role: { code: string };
  } | null;
}): AdminFarmVerificationDto {
  return {
    id: record.id,
    targetType: "FARM",
    targetId: record.targetId,
    decision: record.decision as "VERIFIED" | "REJECTED",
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

export function toAdminFarmDetailDto(
  farm: {
    id: string;
    ownerUserId: string;
    nameBn: string;
    nameEn: string;
    districtBn: string;
    upazilaBn: string;
    addressBn: string;
    farmTypeBn: string;
    currency: string;
    status: string;
    version: number;
    createdAt: Date;
    updatedAt: Date;
    owner: {
      id: string;
      displayNameBn: string;
      displayNameEn: string;
      phone: string;
      status: string;
    };
    subscription: { plan: string; status: string } | null;
    _count: { ponds: number; cultureCycles: number; members: number };
  },
  verification: Parameters<typeof toAdminFarmVerificationDto>[0] | null,
  options: {
    includeOperationalDetails: boolean;
    includeSubscription: boolean;
  }
): AdminFarmDetailDto {
  return {
    id: farm.id,
    ownerUserId: farm.ownerUserId,
    nameBn: farm.nameBn,
    nameEn: farm.nameEn,
    districtBn: farm.districtBn,
    upazilaBn: farm.upazilaBn,
    ...(options.includeOperationalDetails
      ? {
          addressBn: farm.addressBn,
          owner: toAdminFarmOwnerDto(farm.owner),
        }
      : {}),
    farmTypeBn: farm.farmTypeBn,
    currency: farm.currency,
    status: farm.status,
    version: farm.version,
    createdAt: farm.createdAt,
    updatedAt: farm.updatedAt,
    counts: farm._count,
    ...(options.includeSubscription
      ? { subscription: farm.subscription }
      : {}),
    verification: verification
      ? toAdminFarmVerificationDto(verification)
      : null,
  };
}

export function toAdminFarmMembersDto(
  farm: {
    id: string;
    ownerUserId: string;
    owner: {
      id: string;
      displayNameBn: string;
      displayNameEn: string;
      phone: string;
      status: string;
    };
    members: Array<{
      id: string;
      userId: string | null;
      nameBn: string;
      phone: string;
      role: string;
      inviteStatus: string;
      status: string;
      createdAt: Date;
      updatedAt: Date;
    }>;
  }
): AdminFarmMembersDto {
  const members: AdminFarmMembershipDto[] = farm.members.map((member) => ({
    id: member.id,
    userId: member.userId,
    nameBn: member.nameBn,
    maskedPhone: maskPhoneNumber(member.phone),
    role: member.role,
    inviteStatus: member.inviteStatus,
    status: member.status,
    isOwner: member.userId === farm.ownerUserId,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
  }));

  return {
    farmId: farm.id,
    owner: toAdminFarmOwnerDto(farm.owner),
    members,
  };
}

export function toAdminFarmStatusDto(farm: {
  id: string;
  nameBn: string;
  nameEn: string;
  status: string;
  version: number;
  updatedAt: Date;
}): AdminFarmStatusDto {
  return {
    id: farm.id,
    nameBn: farm.nameBn,
    nameEn: farm.nameEn,
    status: farm.status,
    version: farm.version,
    updatedAt: farm.updatedAt,
  };
}

export interface FarmActivityRawRow {
  source: string;
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  result: string;
  createdAt: Date | string;
  actorId: string | null;
  actorName: string | null;
  actorRoleCode: string | null;
  detailsBefore: unknown;
  detailsAfter: unknown;
}

function normalizeJson(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

export function toAdminFarmActivityDto(
  row: FarmActivityRawRow,
  options: { includeDetails?: boolean } = {}
): AdminFarmActivityDto {
  const createdAt =
    row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt);
  return {
    source: row.source === "FARM_AUDIT" ? "FARM_AUDIT" : "ADMIN_AUDIT",
    id: row.id,
    action: redactSensitiveText(row.action, 120) ?? "",
    targetType: row.targetType,
    targetId: row.targetId,
    reason: redactSensitiveText(row.reason) ?? "",
    result: row.result,
    createdAt,
    actor: row.actorId
      ? {
          id: row.actorId,
          displayName:
            redactSensitiveText(row.actorName, 120) ?? "Unknown actor",
          roleCode: row.actorRoleCode,
        }
      : null,
    ...(options.includeDetails
      ? {
          beforeJson: redactSensitiveValue(normalizeJson(row.detailsBefore)),
          afterJson: redactSensitiveValue(normalizeJson(row.detailsAfter)),
        }
      : {}),
  };
}
