export interface AdminFarmListItemDto {
  id: string;
  nameBn: string;
  nameEn: string;
  districtBn: string;
  upazilaBn: string;
  status: string;
  createdAt: Date;
  subscription: { plan: string; status: string } | null;
  _count: { ponds: number; cultureCycles: number; members: number };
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
