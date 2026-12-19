import { HarvestType, type Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import type { CreateHarvestInput } from "../validations/harvest.validation.js";

export class HarvestRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findCycleByIdTx(tx: Prisma.TransactionClient, cycleId: string) {
    return tx.cultureCycle.findUnique({ where: { id: cycleId } });
  }

  createHarvestTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      pondId: string;
      cycleId: string;
      avgWeightG: number;
      grossTotal: string;
      recordedByUserId: string;
      recordedByBn: string;
      body: CreateHarvestInput;
    }
  ) {
    return tx.harvest.create({
      data: {
        farmId: params.farmId,
        pondId: params.pondId,
        cycleId: params.cycleId,
        harvestType: params.body.harvestType as HarvestType,
        harvestDate: new Date(params.body.harvestDate),
        speciesBn: params.body.speciesBn,
        fishCount: params.body.fishCount,
        totalWeightKg: params.body.totalWeightKg,
        avgWeightG: params.avgWeightG,
        pricePerKg: params.body.pricePerKg,
        grossTotal: params.grossTotal,
        notesBn: params.body.notesBn,
        closedCycle: params.body.closeCycle,
        recordedByUserId: params.recordedByUserId,
        recordedByBn: params.recordedByBn,
      },
    });
  }

  closeCycleTx(
    tx: Prisma.TransactionClient,
    cycleId: string,
    actualEndDate: Date
  ) {
    return tx.cultureCycle.update({
      where: { id: cycleId },
      data: {
        status: "CLOSED",
        actualEndDate,
        version: { increment: 1 },
      },
    });
  }

  createHarvestAuditEventTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      harvestId: string;
      actionBn: string;
      actorUserId: string;
      actorNameBn: string;
      nextJson: Prisma.InputJsonValue;
      requestId: string;
    }
  ) {
    return tx.auditEvent.create({
      data: {
        farmId: params.farmId,
        entityType: "HARVEST",
        entityId: params.harvestId,
        actionBn: params.actionBn,
        actorUserId: params.actorUserId,
        actorNameBn: params.actorNameBn,
        reasonBn: "Harvest recorded",
        nextJson: params.nextJson,
        requestId: params.requestId,
      },
    });
  }
}

export const harvestRepository = new HarvestRepository();
