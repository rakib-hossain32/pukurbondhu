import type { GrowthSample } from "../../../../generated/prisma/client.js";
import type { GrowthSampleDto } from "../dto/growth.dto.js";

export function toGrowthSampleDto(sample: GrowthSample): GrowthSampleDto {
  return {
    id: sample.id,
    farmId: sample.farmId,
    pondId: sample.pondId,
    cycleId: sample.cycleId,
    sampleDate: sample.sampleDate,
    sampleCount: sample.sampleCount,
    totalSampleWeightKg: Number(sample.totalSampleWeightKg),
    avgWeightG: Number(sample.avgWeightG),
    prevAvgWeightG:
      sample.prevAvgWeightG !== null ? Number(sample.prevAvgWeightG) : null,
    measurementMethodBn: sample.measurementMethodBn,
    notesBn: sample.notesBn,
    recordedByUserId: sample.recordedByUserId,
    recordedByBn: sample.recordedByBn,
    createdAt: sample.createdAt,
  };
}
