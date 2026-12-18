export interface FeedProductDto {
  id: string;
  farmId: string;
  nameBn: string;
  brandBn: string;
  feedTypeBn: string;
  categoryBn: string;
  unit: string;
  openingKg: number;
  purchasedKg: number;
  consumedKg: number;
  adjustedKg: number;
  remainingKg: number;
  minAlertKg: number;
  pricePerKg: number;
  supplierBn: string;
  status: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface FeedPurchaseDto {
  id: string;
  farmId: string;
  feedProductId: string;
  supplierBn: string;
  purchaseDate: Date;
  quantityKg: number;
  unitCost: number;
  totalCost: number;
  paymentStatus: string;
  notesBn: string;
  createdByUserId: string;
  createdAt: Date;
}

export interface InventoryMovementDto {
  id: string;
  farmId: string;
  feedProductId: string;
  movementType: string;
  quantityDeltaKg: number;
  unitCost: number;
  referenceType: string | null;
  referenceId: string | null;
  actorNameBn: string;
  occurredAt: Date;
  reasonBn: string;
  createdAt: Date;
}
