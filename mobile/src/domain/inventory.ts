import type { FeedProduct, InventoryMovement } from '@/types/domain';

export interface InventoryBalanceInputs {
  opening?: number;
  purchased?: number;
  returned?: number;
  transferIn?: number;
  consumed?: number;
  spoiled?: number;
  transferOut?: number;
  adjusted?: number;
}

export function calcInventoryBalance({
  opening = 0,
  purchased = 0,
  returned = 0,
  transferIn = 0,
  consumed = 0,
  spoiled = 0,
  transferOut = 0,
  adjusted = 0,
}: InventoryBalanceInputs): number {
  const bal =
    Number(opening) +
    Number(purchased) +
    Number(returned) +
    Number(transferIn) -
    Number(consumed) -
    Number(spoiled) -
    Number(transferOut) +
    Number(adjusted);
  return Math.round(bal * 100) / 100;
}

export function calcInventoryFromMovements(
  movements: readonly InventoryMovement[]
): {
  opening: number;
  purchased: number;
  returned: number;
  transferIn: number;
  consumed: number;
  spoiled: number;
  transferOut: number;
  adjusted: number;
  closingBalanceKg: number;
} {
  let opening = 0;
  let purchased = 0;
  let returned = 0;
  let transferIn = 0;
  let consumed = 0;
  let spoiled = 0;
  let transferOut = 0;
  let adjusted = 0;

  for (const m of movements) {
    const absQty = Math.abs(Number(m.quantityDeltaKg) || 0);
    switch (m.movementType) {
      case 'OPENING':
        opening += absQty;
        break;
      case 'PURCHASE':
        purchased += absQty;
        break;
      case 'RETURN':
        returned += absQty;
        break;
      case 'TRANSFER_IN':
        transferIn += absQty;
        break;
      case 'CONSUMPTION':
        consumed += absQty;
        break;
      case 'SPOILAGE':
        spoiled += absQty;
        break;
      case 'TRANSFER_OUT':
        transferOut += absQty;
        break;
      case 'ADJUSTMENT':
        adjusted += Number(m.quantityDeltaKg) || 0;
        break;
    }
  }

  return {
    opening: Math.round(opening * 100) / 100,
    purchased: Math.round(purchased * 100) / 100,
    returned: Math.round(returned * 100) / 100,
    transferIn: Math.round(transferIn * 100) / 100,
    consumed: Math.round(consumed * 100) / 100,
    spoiled: Math.round(spoiled * 100) / 100,
    transferOut: Math.round(transferOut * 100) / 100,
    adjusted: Math.round(adjusted * 100) / 100,
    closingBalanceKg: calcInventoryBalance({
      opening,
      purchased,
      returned,
      transferIn,
      consumed,
      spoiled,
      transferOut,
      adjusted,
    }),
  };
}

export function isFeedStockLow(product: Pick<FeedProduct, 'remainingKg' | 'minAlertKg'>): boolean {
  return product.remainingKg < product.minAlertKg;
}
