export interface CultureCycleDto {
  id: string;
  farmId: string;
  pondId: string;
  nameBn: string;
  cultureMethodBn: string;
  speciesIds: string[];
  speciesBn: string;
  speciesEn: string;
  responsibleMemberId: string | null;
  startDate: Date;
  expectedEndDate: Date | null;
  actualEndDate: Date | null;
  status: string;
  notesBn: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}
