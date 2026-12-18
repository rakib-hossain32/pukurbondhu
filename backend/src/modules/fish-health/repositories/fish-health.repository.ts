import { getPrisma } from "../../../database/prisma-client.js";
import type { MortalityLogInput } from "../validations/fish-health.validation.js";

export class FishHealthRepository {
  findCycleById(cycleId: string) {
    return getPrisma().cultureCycle.findUnique({
      where: { id: cycleId },
      select: { id: true, farmId: true, pondId: true },
    });
  }

  createMortalityLog(params: {
    farmId: string;
    pondId: string;
    cycleId: string;
    recordedByUserId: string;
    recordedByBn: string;
    body: MortalityLogInput;
  }) {
    return getPrisma().mortalityLog.create({
      data: {
        farmId: params.farmId,
        pondId: params.pondId,
        cycleId: params.cycleId,
        recordedDate: new Date(params.body.recordedDate),
        recordedTime: params.body.recordedTime,
        speciesBn: params.body.speciesBn,
        mortalityCount: params.body.mortalityCount,
        estimatedWeightKg: params.body.estimatedWeightKg,
        symptomsBn: params.body.symptomsBn,
        fishBehaviourBn: params.body.fishBehaviourBn,
        actionTakenBn: params.body.actionTakenBn,
        consultedOfficer: params.body.consultedOfficer,
        nonDiagnosticDisclaimerAccepted: params.body.nonDiagnosticDisclaimerAccepted,
        recordedByUserId: params.recordedByUserId,
        recordedByBn: params.recordedByBn,
      },
    });
  }
}

export const fishHealthRepository = new FishHealthRepository();
