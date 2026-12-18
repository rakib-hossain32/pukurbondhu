import type {
  FeedProduct,
  FeedPurchase,
  InventoryMovement,
} from "../../../../generated/prisma/client.js";
import type {
  FeedProductDto,
  FeedPurchaseDto,
  InventoryMovementDto,
} from "../dto/inventory.dto.js";

export function toFeedProductDto(p: FeedProduct): FeedProductDto {
  return {
    id: p.id,
    farmId: p.farmId,
    nameBn: p.nameBn,
    brandBn: p.brandBn,
    feedTypeBn: p.feedTypeBn,
    categoryBn: p.categoryBn,
    unit: p.unit,
    openingKg: Number(p.openingKg),
    purchasedKg: Number(p.purchasedKg),
    consumedKg: Number(p.consumedKg),
    adjustedKg: Number(p.adjustedKg),
    remainingKg: Number(p.remainingKg),
    minAlertKg: Number(p.minAlertKg),
    pricePerKg: Number(p.pricePerKg),
    supplierBn: p.supplierBn,
    status: p.status,
    version: p.version,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function toFeedPurchaseDto(p: FeedPurchase): FeedPurchaseDto {
  return {
    id: p.id,
    farmId: p.farmId,
    feedProductId: p.feedProductId,
    supplierBn: p.supplierBn,
    purchaseDate: p.purchaseDate,
    quantityKg: Number(p.quantityKg),
    unitCost: Number(p.unitCost),
    totalCost: Number(p.totalCost),
    paymentStatus: p.paymentStatus,
    notesBn: p.notesBn,
    createdByUserId: p.createdByUserId,
    createdAt: p.createdAt,
  };
}

export function toInventoryMovementDto(m: InventoryMovement): InventoryMovementDto {
  return {
    id: m.id,
    farmId: m.farmId,
    feedProductId: m.feedProductId,
    movementType: m.movementType,
    quantityDeltaKg: Number(m.quantityDeltaKg),
    unitCost: Number(m.unitCost),
    referenceType: m.referenceType,
    referenceId: m.referenceId,
    actorNameBn: m.actorNameBn,
    occurredAt: m.occurredAt,
    reasonBn: m.reasonBn,
    createdAt: m.createdAt,
  };
}
