import type { FeedingSession, Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";

export class FeedRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findActiveFeedProductsByFarm(farmId: string) {
    return getPrisma().feedProduct.findMany({
      where: { farmId, status: "ACTIVE" },
      orderBy: { nameBn: "asc" },
    });
  }

  findCycleByIdTx(tx: Prisma.TransactionClient, cycleId: string) {
    return tx.cultureCycle.findUnique({ where: { id: cycleId } });
  }

  findFeedProductInFarmTx(
    tx: Prisma.TransactionClient,
    feedProductId: string,
    farmId: string
  ) {
    return tx.feedProduct.findFirst({
      where: { id: feedProductId, farmId },
    });
  }

  createFeedLogTx(
    tx: Prisma.TransactionClient,
    data: {
      farmId: string;
      pondId: string;
      cycleId: string;
      feedProductId: string;
      feedNameSnapshotBn: string;
      feedBrandSnapshotBn: string;
      feedCategorySnapshotBn: string;
      occurredAt: Date;
      feedingSession: FeedingSession;
      quantityKg: number;
      costSnapshot: number;
      recordedByUserId: string;
      recordedByBn: string;
      overrideReasonBn: string | null;
      notesBn: string;
      clientMutationId?: string;
    }
  ) {
    return tx.feedLog.create({ data });
  }

  async decrementStockAtomicTx(
    tx: Prisma.TransactionClient,
    params: {
      feedProductId: string;
      expectedVersion: number;
      quantityKg: number;
      requireSufficientStock: boolean;
    }
  ): Promise<boolean> {
    const res = await tx.feedProduct.updateMany({
      where: {
        id: params.feedProductId,
        version: params.expectedVersion,
        ...(params.requireSufficientStock
          ? { remainingKg: { gte: params.quantityKg } }
          : {}),
      },
      data: {
        consumedKg: { increment: params.quantityKg },
        remainingKg: { decrement: params.quantityKg },
        version: { increment: 1 },
      },
    });
    return res.count > 0;
  }

  createConsumptionMovementTx(
    tx: Prisma.TransactionClient,
    data: {
      farmId: string;
      feedProductId: string;
      quantityKg: number;
      unitCost: number;
      feedLogId: string;
      actorNameBn: string;
      occurredAt: Date;
      reasonBn: string;
    }
  ) {
    return tx.inventoryMovement.create({
      data: {
        farmId: data.farmId,
        feedProductId: data.feedProductId,
        movementType: "CONSUMPTION",
        quantityDeltaKg: -data.quantityKg,
        unitCost: data.unitCost,
        referenceType: "FEED_LOG",
        referenceId: data.feedLogId,
        actorNameBn: data.actorNameBn,
        occurredAt: data.occurredAt,
        reasonBn: data.reasonBn,
      },
    });
  }

  createFeedAuditEventTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      feedLogId: string;
      actorUserId: string;
      actorNameBn: string;
      feedProductId: string;
      quantityKg: number;
      costSnapshot: number;
      requestId: string;
    }
  ) {
    return tx.auditEvent.create({
      data: {
        farmId: params.farmId,
        entityType: "FEED_LOG",
        entityId: params.feedLogId,
        actionBn: "খাদ্য প্রয়োগ নথিভুক্ত",
        actorUserId: params.actorUserId,
        actorNameBn: params.actorNameBn,
        reasonBn: "Daily feed recorded",
        nextJson: {
          feedProductId: params.feedProductId,
          quantityKg: params.quantityKg,
          costSnapshot: params.costSnapshot,
        },
        requestId: params.requestId,
      },
    });
  }
}

export const feedRepository = new FeedRepository();
