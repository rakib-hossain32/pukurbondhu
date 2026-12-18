import type { MortalityLog } from "../../../../generated/prisma/client.js";
import type { MortalityLogDto } from "../dto/fish-health.dto.js";

export function toMortalityLogDto(log: MortalityLog): MortalityLogDto {
  return {
    id: log.id,
    farmId: log.farmId,
    pondId: log.pondId,
    cycleId: log.cycleId,
    recordedDate: log.recordedDate,
    recordedTime: log.recordedTime,
    speciesBn: log.speciesBn,
    mortalityCount: log.mortalityCount,
    estimatedWeightKg:
      log.estimatedWeightKg !== null ? Number(log.estimatedWeightKg) : null,
    symptomsBn: log.symptomsBn,
    fishBehaviourBn: log.fishBehaviourBn,
    actionTakenBn: log.actionTakenBn,
    consultedOfficer: log.consultedOfficer,
    nonDiagnosticDisclaimerAccepted: log.nonDiagnosticDisclaimerAccepted,
    recordedByUserId: log.recordedByUserId,
    recordedByBn: log.recordedByBn,
    createdAt: log.createdAt,
  };
}
