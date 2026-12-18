export interface GrowthSampleDto {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string;
  sampleDate: Date;
  sampleCount: number;
  totalSampleWeightKg: number;
  avgWeightG: number;
  prevAvgWeightG: number | null;
  measurementMethodBn: string;
  notesBn: string;
  recordedByUserId: string;
  recordedByBn: string;
  createdAt: Date;
}
