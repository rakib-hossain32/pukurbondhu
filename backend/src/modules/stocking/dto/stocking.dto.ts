export interface StockingEventDto {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string;
  speciesId: string | null;
  speciesBn: string;
  hatcheryBn: string;
  stockingDate: Date;
  fingerlingCount: number;
  avgInitialWeight: number;
  weightUnit: string;
  avgInitialWeightG: number;
  initialBiomassKg: number;
  unitPrice: number;
  totalCost: number;
  notesBn: string;
  createdByUserId: string;
  createdAt: Date;
}

export interface FishTransferDto {
  id: string;
  farmId: string;
  fromPondId: string;
  toPondId: string;
  fromCycleId: string;
  toCycleId: string;
  speciesBn: string;
  transferDate: Date;
  fishCount: number;
  estimatedWeightKg: number;
  actorUserId: string;
  actorNameBn: string;
  notesBn: string;
  createdAt: Date;
}
