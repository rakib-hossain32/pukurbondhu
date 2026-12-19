export interface AdminFarmListItemDto {
  id: string;
  nameBn: string;
  nameEn: string;
  districtBn: string;
  upazilaBn: string;
  status: string;
  createdAt: Date;
  subscription?: { plan: string; status: string } | null;
  _count: { ponds: number; cultureCycles: number; members: number };
}

export interface AdminFarmOwnerDto {
  id: string;
  displayNameBn: string;
  displayNameEn: string;
  maskedPhone: string;
  status: string;
}

export interface AdminFarmDetailDto {
  id: string;
  ownerUserId: string;
  nameBn: string;
  nameEn: string;
  districtBn: string;
  upazilaBn: string;
  addressBn?: string;
  farmTypeBn: string;
  currency: string;
  status: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  counts: { ponds: number; cultureCycles: number; members: number };
  owner?: AdminFarmOwnerDto | null;
  subscription?: { plan: string; status: string } | null;
  verification: AdminFarmVerificationDto | null;
}

export interface AdminFarmMembershipDto {
  id: string;
  userId: string | null;
  nameBn: string;
  maskedPhone: string;
  role: string;
  inviteStatus: string;
  status: string;
  isOwner: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminFarmMembersDto {
  farmId: string;
  owner: AdminFarmOwnerDto;
  members: AdminFarmMembershipDto[];
}

export interface AdminFarmVerificationDto {
  id: string;
  targetType: "FARM";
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

export interface AdminFarmStatusDto {
  id: string;
  nameBn: string;
  nameEn: string;
  status: string;
  version: number;
  updatedAt: Date;
}

export interface AdminFarmActivityDto {
  source: "ADMIN_AUDIT" | "FARM_AUDIT";
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  result: string;
  createdAt: Date;
  actor: {
    id: string;
    displayName: string;
    roleCode: string | null;
  } | null;
  beforeJson?: unknown;
  afterJson?: unknown;
}

export interface AdminSupportInspectFarmDto {
  id: string;
  nameBn: string;
  nameEn: string;
  districtBn: string;
  upazilaBn: string;
  status: string;
  ponds: Array<{ id: string; nameBn: string; status: string; areaUnit: string }>;
  syncOperations: Array<{
    id: string;
    entityType: string;
    status: string;
    errorMessage: string | null;
    createdAt: Date;
  }>;
}
