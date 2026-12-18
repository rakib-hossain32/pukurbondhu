import type { Harvest } from "../../../../generated/prisma/client.js";
import type { HarvestDto } from "../dto/harvest.dto.js";

export function toHarvestDto(record: Harvest): HarvestDto {
  return {
    id: record.id,
    farmId: record.farmId,
    pondId: record.pondId,
    cycleId: record.cycleId,
    harvestType: record.harvestType,
    harvestDate: record.harvestDate,
    speciesBn: record.speciesBn,
    fishCount: record.fishCount,
    totalWeightKg: Number(record.totalWeightKg),
    avgWeightG: Number(record.avgWeightG),
    pricePerKg: Number(record.pricePerKg),
    grossTotal: Number(record.grossTotal),
    notesBn: record.notesBn,
    closedCycle: record.closedCycle,
    recordedByUserId: record.recordedByUserId,
    recordedByBn: record.recordedByBn,
    createdAt: record.createdAt,
  };
}
