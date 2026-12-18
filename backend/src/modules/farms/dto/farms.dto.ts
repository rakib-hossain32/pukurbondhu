export interface FarmDto {
  id: string;
  ownerUserId: string;
  nameBn: string;
  nameEn: string;
  districtBn: string;
  upazilaBn: string;
  addressBn: string;
  farmTypeBn: string;
  status: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  subscription?: {
    plan: string;
    status: string;
    endAt?: Date | null;
  } | null;
  _count?: {
    ponds: number;
  };
}

export interface FarmDetailResponseDto {
  farm: FarmDto;
  role: string;
  assignedPondIds: string[] | null;
}
