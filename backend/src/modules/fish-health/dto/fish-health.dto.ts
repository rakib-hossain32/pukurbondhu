export interface MortalityLogDto {
  id: string;
  farmId: string;
  pondId: string;
  cycleId: string;
  recordedDate: Date;
  recordedTime: string;
  speciesBn: string;
  mortalityCount: number;
  estimatedWeightKg: number | null;
  symptomsBn: string;
  fishBehaviourBn: string;
  actionTakenBn: string;
  consultedOfficer: boolean;
  nonDiagnosticDisclaimerAccepted: boolean;
  recordedByUserId: string;
  recordedByBn: string;
  createdAt: Date;
}
