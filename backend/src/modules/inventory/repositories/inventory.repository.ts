import {
  InventoryMovementType,
  PaymentStatus,
  type Prisma,
} from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import type { CreateFeedProductInput, FeedPurchaseInput } from "../validations/inventory.validation.js";

export class InventoryRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findFeedProductInFarmTx(
    tx: Prisma.TransactionClient,
    farmId: string,
    feedProductId: string
  ) {
    return tx.feedProduct.findFirst({
      where: { id: feedProductId, farmId },
    });
  }

  createFeedProductTx(
    tx: Prisma.TransactionClient,
    farmId: string,
    body: CreateFeedProductInput
  ) {
    return tx.feedProduct.create({
      data: {
        farmId,
        nameBn: body.nameBn,
        brandBn: body.brandBn,
        feedTypeBn: body.feedTypeBn,
        categoryBn: body.categoryBn,
        openingKg: body.openingKg,
        remainingKg: body.openingKg,
        minAlertKg: body.minAlertKg,
        pricePerKg: body.pricePerKg,
        supplierBn: body.supplierBn,
      },
    });
  }

  createFeedPurchaseTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      userId: string;
      body: FeedPurchaseInput;
      totalCost: number;
    }
  ) {
    return tx.feedPurchase.create({
      data: {
        farmId: params.farmId,
        feedProductId: params.body.feedProductId,
        supplierBn: params.body.supplierBn,
        purchaseDate: new Date(params.body.purchaseDate),
        quantityKg: params.body.quantityKg,
        unitCost: params.body.unitCost,
        totalCost: params.totalCost,
        paymentStatus: params.body.paymentStatus as PaymentStatus,
        notesBn: params.body.notesBn,
        createdByUserId: params.userId,
      },
    });
  }

  async incrementStockForPurchaseAtomicTx(
    tx: Prisma.TransactionClient,
    params: {
      productId: string;
      farmId: string;
      expectedVersion: number;
      quantityKg: number;
      unitCost: number;
    }
  ): Promise<boolean> {
    const res = await tx.feedProduct.updateMany({
      where: {
        id: params.productId,
        farmId: params.farmId,
        version: params.expectedVersion,
      },
      data: {
        purchasedKg: { increment: params.quantityKg },
        remainingKg: { increment: params.quantityKg },
        pricePerKg: params.unitCost,
        version: { increment: 1 },
      },
    });
    return res.count > 0;
  }

  async applyAdjustmentAtomicTx(
    tx: Prisma.TransactionClient,
    params: {
      productId: string;
      farmId: string;
      expectedVersion: number;
      quantityDeltaKg: number;
      nextRemainingKg: number;
    }
  ): Promise<boolean> {
    const res = await tx.feedProduct.updateMany({
      where: {
        id: params.productId,
        farmId: params.farmId,
        version: params.expectedVersion,
      },
      data: {
        adjustedKg: { increment: params.quantityDeltaKg },
        remainingKg: params.nextRemainingKg,
        version: { increment: 1 },
      },
    });
    return res.count > 0;
  }

  createInventoryMovementTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      feedProductId: string;
      movementType: InventoryMovementType;
      quantityDeltaKg: number;
      unitCost: number;
      referenceType: string;
      referenceId?: string;
      actorNameBn: string;
      reasonBn: string;
    }
  ) {
    return tx.inventoryMovement.create({
      data: {
        farmId: params.farmId,
        feedProductId: params.feedProductId,
        movementType: params.movementType,
        quantityDeltaKg: params.quantityDeltaKg,
        unitCost: params.unitCost,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        actorNameBn: params.actorNameBn,
        reasonBn: params.reasonBn,
      },
    });
  }
}

export const inventoryRepository = new InventoryRepository();
