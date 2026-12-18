export interface PondListCountsDto {
  all: number;
  active: number;
  archived: number;
  activeCycle: number;
}

export interface PondDto {
  id: string;
  farmId: string;
  nameBn: string;
  nameEn: string;
  areaValue: unknown;
  areaUnit: string;
  areaDecimal: unknown;
  waterDepthFt: unknown;
  pondTypeBn: string;
  cultureSystemBn: string;
  locationBn: string;
  status: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  cycles?: Array<{
    id: string;
    nameBn: string;
    speciesBn: string;
    speciesEn: string;
    status: string;
    startDate: Date;
  }>;
}
