export interface WaterQualityLogDto {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string | null;
  measuredAt: Date;
  ph: number | null;
  dissolvedOxygenMgL: number | null;
  tempCelsius: number | null;
  ammoniaMgL: number | null;
  alkalinityMgL: number | null;
  transparencyCm: number | null;
  methodBn: string;
  deviceBn: string;
  calibrated: boolean;
  flagStatus: string;
  notesBn: string;
  recordedByUserId: string;
  recordedByBn: string;
  createdAt: Date;
}
