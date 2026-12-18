import type { FishTransfer, StockingEvent } from "../../../../generated/prisma/client.js";
import type { FishTransferDto, StockingEventDto } from "../dto/stocking.dto.js";

export function toStockingEventDto(record: StockingEvent): StockingEventDto {
  return {
    id: record.id,
    farmId: record.farmId,
    pondId: record.pondId,
    cycleId: record.cycleId,
    speciesId: record.speciesId,
    speciesBn: record.speciesBn,
    hatcheryBn: record.hatcheryBn,
    stockingDate: record.stockingDate,
    fingerlingCount: record.fingerlingCount,
    avgInitialWeight: Number(record.avgInitialWeight),
    weightUnit: record.weightUnit,
    avgInitialWeightG: Number(record.avgInitialWeightG),
    initialBiomassKg: Number(record.initialBiomassKg),
    unitPrice: Number(record.unitPrice),
    totalCost: Number(record.totalCost),
    notesBn: record.notesBn,
    createdByUserId: record.createdByUserId,
    createdAt: record.createdAt,
  };
}

export function toFishTransferDto(record: FishTransfer): FishTransferDto {
  return {
    id: record.id,
    farmId: record.farmId,
    fromPondId: record.fromPondId,
    toPondId: record.toPondId,
    fromCycleId: record.fromCycleId,
    toCycleId: record.toCycleId,
    speciesBn: record.speciesBn,
    transferDate: record.transferDate,
    fishCount: record.fishCount,
    estimatedWeightKg: Number(record.estimatedWeightKg),
    actorUserId: record.actorUserId,
    actorNameBn: record.actorNameBn,
    notesBn: record.notesBn,
    createdAt: record.createdAt,
  };
}
