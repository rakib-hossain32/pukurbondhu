import { WeightUnit, type Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import type { CreateStockingInput, TransferInput } from "../validations/stocking.validation.js";

export class StockingRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findCycleById(cycleId: string) {
    return getPrisma().cultureCycle.findUnique({
      where: { id: cycleId },
      select: { id: true, farmId: true, pondId: true },
    });
  }

  createStockingEvent(params: {
    farmId: string;
    pondId: string;
    cycleId: string;
    avgWeightG: number;
    initialBiomassKg: number;
    totalCost: number;
    createdByUserId: string;
    body: CreateStockingInput;
  }) {
    return getPrisma().stockingEvent.create({
      data: {
        farmId: params.farmId,
        pondId: params.pondId,
        cycleId: params.cycleId,
        speciesId: params.body.speciesId,
        speciesBn: params.body.speciesBn,
        hatcheryBn: params.body.hatcheryBn,
        stockingDate: new Date(params.body.stockingDate),
        fingerlingCount: params.body.fingerlingCount,
        avgInitialWeight: params.body.avgInitialWeight,
        weightUnit: params.body.weightUnit as WeightUnit,
        avgInitialWeightG: params.avgWeightG,
        initialBiomassKg: params.initialBiomassKg,
        unitPrice: params.body.unitPrice,
        totalCost: params.totalCost,
        notesBn: params.body.notesBn,
        createdByUserId: params.createdByUserId,
      },
    });
  }

  findPondsInFarmTx(
    tx: Prisma.TransactionClient,
    farmId: string,
    pondIds: string[]
  ) {
    return tx.pond.findMany({
      where: { farmId, id: { in: pondIds } },
      select: { id: true },
    });
  }

  findCyclesInFarmTx(
    tx: Prisma.TransactionClient,
    farmId: string,
    cycleIds: string[]
  ) {
    return tx.cultureCycle.findMany({
      where: { farmId, id: { in: cycleIds } },
      select: { id: true, pondId: true },
    });
  }

  createFishTransferTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      actorUserId: string;
      actorNameBn: string;
      body: TransferInput;
    }
  ) {
    return tx.fishTransfer.create({
      data: {
        farmId: params.farmId,
        fromPondId: params.body.fromPondId,
        toPondId: params.body.toPondId,
        fromCycleId: params.body.fromCycleId,
        toCycleId: params.body.toCycleId,
        speciesBn: params.body.speciesBn,
        transferDate: new Date(params.body.transferDate),
        fishCount: params.body.fishCount,
        estimatedWeightKg: params.body.estimatedWeightKg,
        actorUserId: params.actorUserId,
        actorNameBn: params.actorNameBn,
        notesBn: params.body.notesBn,
      },
    });
  }

  createTransferAuditEventTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      transferId: string;
      actorUserId: string;
      actorNameBn: string;
      nextJson: Prisma.InputJsonValue;
      requestId: string;
    }
  ) {
    return tx.auditEvent.create({
      data: {
        farmId: params.farmId,
        entityType: "FISH_TRANSFER",
        entityId: params.transferId,
        actionBn: "মাছ স্থানান্তর",
        actorUserId: params.actorUserId,
        actorNameBn: params.actorNameBn,
        reasonBn: "Stock transfer",
        nextJson: params.nextJson,
        requestId: params.requestId,
      },
    });
  }
}

export const stockingRepository = new StockingRepository();
