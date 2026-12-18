export interface HarvestDto {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string;
  harvestType: string;
  harvestDate: Date;
  speciesBn: string;
  fishCount: number;
  totalWeightKg: number;
  avgWeightG: number;
  pricePerKg: number;
  grossTotal: number;
  notesBn: string;
  closedCycle: boolean;
  recordedByUserId: string;
  recordedByBn: string;
  createdAt: Date;
}
