import { getPrisma } from "../../../database/prisma-client.js";
import type { GrowthSampleInput } from "../validations/growth.validation.js";

export class GrowthRepository {
  findCycleById(cycleId: string) {
    return getPrisma().cultureCycle.findUnique({
      where: { id: cycleId },
      select: { id: true, farmId: true, pondId: true },
    });
  }

  findPreviousAvgWeight(cycleId: string) {
    return getPrisma().growthSample.findFirst({
      where: { cycleId },
      orderBy: { sampleDate: "desc" },
      select: { avgWeightG: true },
    });
  }

  createGrowthSample(params: {
    farmId: string;
    pondId: string;
    cycleId: string;
    avgWeightG: number;
    prevAvgWeightG: number | null;
    recordedByUserId: string;
    recordedByBn: string;
    body: GrowthSampleInput;
  }) {
    return getPrisma().growthSample.create({
      data: {
        farmId: params.farmId,
        pondId: params.pondId,
        cycleId: params.cycleId,
        sampleDate: new Date(params.body.sampleDate),
        sampleCount: params.body.sampleCount,
        totalSampleWeightKg: params.body.totalSampleWeightKg,
        avgWeightG: params.avgWeightG,
        prevAvgWeightG: params.prevAvgWeightG,
        measurementMethodBn: params.body.measurementMethodBn,
        notesBn: params.body.notesBn,
        recordedByUserId: params.recordedByUserId,
        recordedByBn: params.recordedByBn,
      },
    });
  }
}

export const growthRepository = new GrowthRepository();
