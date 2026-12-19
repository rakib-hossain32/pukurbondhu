import { InventoryMovementType } from "../../../../generated/prisma/client.js";
import {
  formatMinorUnits,
  multiplyDecimalToMinorUnits,
} from "../../../common/domain/money.js";
import {
  ConflictError,
  InsufficientStockError,
  NotFoundError,
} from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import type {
  FeedProductDto,
  FeedPurchaseDto,
  InventoryMovementDto,
} from "../dto/inventory.dto.js";
import {
  toFeedProductDto,
  toFeedPurchaseDto,
  toInventoryMovementDto,
} from "../mappers/inventory.mapper.js";
import {
  inventoryRepository,
  type InventoryRepository,
} from "../repositories/inventory.repository.js";
import type {
  AdjustInventoryInput,
  CreateFeedProductInput,
  FeedPurchaseInput,
} from "../validations/inventory.validation.js";

export class InventoryService {
  constructor(
    private readonly repo: InventoryRepository = inventoryRepository
  ) {}

  async createFeedProduct(
    farmId: string,
    actor: AuthenticatedMobileUser,
    body: CreateFeedProductInput
  ): Promise<FeedProductDto> {
    const product = await this.repo.withTransaction(async (tx) => {
      const created = await this.repo.createFeedProductTx(tx, farmId, body);
      if (body.openingKg > 0) {
        await this.repo.createInventoryMovementTx(tx, {
          farmId,
          feedProductId: created.id,
          movementType: InventoryMovementType.OPENING,
          quantityDeltaKg: body.openingKg,
          unitCost: body.pricePerKg,
          referenceType: "FEED_PRODUCT",
          referenceId: created.id,
          actorNameBn: actor.displayNameBn,
          reasonBn: "Opening balance",
        });
      }
      return created;
    });

    return toFeedProductDto(product);
  }

  async recordFeedPurchase(
    farmId: string,
    actor: AuthenticatedMobileUser,
    body: FeedPurchaseInput
  ): Promise<{ purchase: FeedPurchaseDto; movement: InventoryMovementDto }> {
    const totalCostMinor = multiplyDecimalToMinorUnits(
      body.quantityKg,
      3,
      body.unitCost,
      2,
      2
    );
    const totalCost = formatMinorUnits(totalCostMinor);

    const result = await this.repo.withTransaction(async (tx) => {
      const product = await this.repo.findFeedProductInFarmTx(
        tx,
        farmId,
        body.feedProductId
      );
      if (!product) {
        throw new NotFoundError("এই খামারের নির্ধারিত খাদ্য পণ্য পাওয়া যায়নি।");
      }

      const purchase = await this.repo.createFeedPurchaseTx(tx, {
        farmId,
        userId: actor.id,
        body,
        totalCost,
      });

      const updated = await this.repo.incrementStockForPurchaseAtomicTx(tx, {
        productId: product.id,
        farmId,
        expectedVersion: product.version,
        quantityKg: body.quantityKg,
        unitCost: body.unitCost,
      });
      if (!updated) {
        throw new ConflictError(
          "খাদ্য মজুদের তথ্যে সমসাময়িক পরিবর্তন হয়েছে; অনুগ্রহ করে আবার চেষ্টা করুন।"
        );
      }

      const movement = await this.repo.createInventoryMovementTx(tx, {
        farmId,
        feedProductId: product.id,
        movementType: InventoryMovementType.PURCHASE,
        quantityDeltaKg: body.quantityKg,
        unitCost: body.unitCost,
        referenceType: "FEED_PURCHASE",
        referenceId: purchase.id,
        actorNameBn: actor.displayNameBn,
        reasonBn: `Purchase from ${body.supplierBn}`,
      });

      return { purchase, movement };
    });

    return {
      purchase: toFeedPurchaseDto(result.purchase),
      movement: toInventoryMovementDto(result.movement),
    };
  }

  async adjustInventory(
    farmId: string,
    actor: AuthenticatedMobileUser,
    body: AdjustInventoryInput
  ): Promise<InventoryMovementDto> {
    const movement = await this.repo.withTransaction(async (tx) => {
      const product = await this.repo.findFeedProductInFarmTx(
        tx,
        farmId,
        body.feedProductId
      );
      if (!product) {
        throw new NotFoundError("এই খামারের খাদ্য পণ্য পাওয়া যায়নি।");
      }

      const currentRemaining = Number(product.remainingKg);
      const nextRemaining = Number(
        (currentRemaining + body.quantityDeltaKg).toFixed(3)
      );
      if (nextRemaining < 0) {
        throw new InsufficientStockError(
          `মজুদের চেয়ে বেশি সমন্বয় বা হ্রাস করা যাবে না (${currentRemaining} kg বাকি আছে)।`
        );
      }

      const updated = await this.repo.applyAdjustmentAtomicTx(tx, {
        productId: product.id,
        farmId,
        expectedVersion: product.version,
        quantityDeltaKg: body.quantityDeltaKg,
        nextRemainingKg: nextRemaining,
      });
      if (!updated) {
        throw new ConflictError(
          "খাদ্য মজুদের তথ্যে সমসাময়িক পরিবর্তন হয়েছে; অনুগ্রহ করে আবার চেষ্টা করুন।"
        );
      }

      return this.repo.createInventoryMovementTx(tx, {
        farmId,
        feedProductId: product.id,
        movementType: body.movementType as InventoryMovementType,
        quantityDeltaKg: body.quantityDeltaKg,
        unitCost: Number(product.pricePerKg),
        referenceType: "MANUAL_ADJUSTMENT",
        actorNameBn: actor.displayNameBn,
        reasonBn: body.reasonBn,
      });
    });

    return toInventoryMovementDto(movement);
  }
}

export const inventoryService = new InventoryService();
