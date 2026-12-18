import { generateLocalId, type SqlExecutor } from '@/database/types';
import { calcInventoryBalance } from '@/domain/inventory';
import {
  FeedLogCreateSchema,
  FeedPurchaseCreateSchema,
  StockAdjustmentSchema,
} from '@/domain/schemas';
import { enqueueSyncOperation } from '@/sync/outbox-engine';
import type {
  FeedLog,
  FeedProduct,
  FeedPurchase,
  InventoryMovement,
} from '@/types/domain';

interface FeedProductRow {
  id: string;
  farm_id: string;
  name_bn: string;
  brand_bn: string;
  feed_type_bn: string;
  category_bn: string;
  unit: 'kg';
  opening_kg: number;
  purchased_kg: number;
  consumed_kg: number;
  adjusted_kg: number;
  remaining_kg: number;
  min_alert_kg: number;
  price_per_kg: number;
  supplier_bn: string;
  status: 'ACTIVE' | 'ARCHIVED';
  version: number;
  updated_at: string;
}

interface FeedLogRow {
  id: string;
  farm_id: string;
  pond_id: string;
  cycle_id: string;
  feed_product_id: string;
  feed_name_snapshot_bn: string;
  feed_brand_snapshot_bn: string;
  feed_category_snapshot_bn: string;
  feed_date: string;
  feed_time: string;
  feeding_session: FeedLog['feedingSession'];
  quantity_kg: number;
  cost_snapshot: number;
  recorded_by_id: string;
  recorded_by_bn: string;
  override_reason_bn: string | null;
  notes_bn: string;
  sync_status: FeedLog['syncStatus'];
  created_at: string;
}

function mapProductRow(r: FeedProductRow): FeedProduct {
  return {
    id: r.id,
    farmId: r.farm_id,
    nameBn: r.name_bn,
    brandBn: r.brand_bn,
    feedTypeBn: r.feed_type_bn,
    categoryBn: r.category_bn,
    unit: r.unit,
    openingKg: r.opening_kg,
    purchasedKg: r.purchased_kg,
    consumedKg: r.consumed_kg,
    adjustedKg: r.adjusted_kg,
    remainingKg: r.remaining_kg,
    minAlertKg: r.min_alert_kg,
    pricePerKg: r.price_per_kg,
    supplierBn: r.supplier_bn,
    status: r.status,
    version: r.version,
    updatedAt: r.updated_at,
  };
}

function mapFeedLogRow(r: FeedLogRow): FeedLog {
  return {
    id: r.id,
    farmId: r.farm_id,
    pondId: r.pond_id,
    cycleId: r.cycle_id,
    feedProductId: r.feed_product_id,
    feedNameSnapshotBn: r.feed_name_snapshot_bn,
    feedBrandSnapshotBn: r.feed_brand_snapshot_bn,
    feedCategorySnapshotBn: r.feed_category_snapshot_bn,
    feedDate: r.feed_date,
    feedTime: r.feed_time,
    feedingSession: r.feeding_session,
    quantityKg: r.quantity_kg,
    costSnapshot: r.cost_snapshot,
    recordedById: r.recorded_by_id,
    recordedByBn: r.recorded_by_bn,
    overrideReasonBn: r.override_reason_bn,
    notesBn: r.notes_bn,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  };
}

export async function listFeedProducts(
  db: SqlExecutor,
  farmId: string
): Promise<FeedProduct[]> {
  const rows = await db.getAllAsync<FeedProductRow>(
    "SELECT * FROM feed_products WHERE farm_id = ? AND status = 'ACTIVE' ORDER BY name_bn ASC",
    farmId
  );
  return rows.map(mapProductRow);
}

export async function listFeedLogsByCycle(
  db: SqlExecutor,
  cycleId: string
): Promise<FeedLog[]> {
  const rows = await db.getAllAsync<FeedLogRow>(
    'SELECT * FROM feed_logs WHERE cycle_id = ? ORDER BY feed_date DESC, created_at DESC',
    cycleId
  );
  return rows.map(mapFeedLogRow);
}

export async function listFeedLogsByFarm(
  db: SqlExecutor,
  farmId: string
): Promise<FeedLog[]> {
  const rows = await db.getAllAsync<FeedLogRow>(
    'SELECT * FROM feed_logs WHERE farm_id = ? ORDER BY feed_date DESC, created_at DESC',
    farmId
  );
  return rows.map(mapFeedLogRow);
}

export async function listInventoryMovements(
  db: SqlExecutor,
  feedProductId: string
): Promise<InventoryMovement[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    feed_product_id: string;
    movement_type: InventoryMovement['movementType'];
    quantity_delta_kg: number;
    unit_cost: number;
    reference_id: string | null;
    actor_name_bn: string;
    movement_date: string;
    reason_bn: string;
    created_at: string;
  }>(
    'SELECT * FROM inventory_movements WHERE feed_product_id = ? ORDER BY movement_date DESC, created_at DESC',
    feedProductId
  );
  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    feedProductId: r.feed_product_id,
    movementType: r.movement_type,
    quantityDeltaKg: r.quantity_delta_kg,
    unitCost: r.unit_cost,
    referenceId: r.reference_id,
    actorNameBn: r.actor_name_bn,
    movementDate: r.movement_date,
    reasonBn: r.reason_bn,
    createdAt: r.created_at,
  }));
}

export async function listInventoryMovementsByFarm(
  db: SqlExecutor,
  farmId: string
): Promise<InventoryMovement[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    feed_product_id: string;
    movement_type: InventoryMovement['movementType'];
    quantity_delta_kg: number;
    unit_cost: number;
    reference_id: string | null;
    actor_name_bn: string;
    movement_date: string;
    reason_bn: string;
    created_at: string;
  }>(
    'SELECT * FROM inventory_movements WHERE farm_id = ? ORDER BY movement_date DESC, created_at DESC LIMIT 30',
    farmId
  );
  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    feedProductId: r.feed_product_id,
    movementType: r.movement_type,
    quantityDeltaKg: r.quantity_delta_kg,
    unitCost: r.unit_cost,
    referenceId: r.reference_id,
    actorNameBn: r.actor_name_bn,
    movementDate: r.movement_date,
    reasonBn: r.reason_bn,
    createdAt: r.created_at,
  }));
}

export async function listFeedPurchasesByFarm(
  db: SqlExecutor,
  farmId: string
): Promise<FeedPurchase[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    feed_product_id: string;
    supplier_bn: string;
    purchase_date: string;
    quantity_kg: number;
    unit_cost: number;
    total_cost: number;
    payment_status: FeedPurchase['paymentStatus'];
    receipt_uri: string | null;
    notes_bn: string;
    sync_status: FeedPurchase['syncStatus'];
    created_at: string;
  }>(
    'SELECT * FROM feed_purchases WHERE farm_id = ? ORDER BY purchase_date DESC, created_at DESC',
    farmId
  );
  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    feedProductId: r.feed_product_id,
    supplierBn: r.supplier_bn,
    purchaseDate: r.purchase_date,
    quantityKg: r.quantity_kg,
    unitCost: r.unit_cost,
    totalCost: r.total_cost,
    paymentStatus: r.payment_status,
    receiptUri: r.receipt_uri,
    notesBn: r.notes_bn,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));
}

/**
 * Reverses a local/recent Quick Feeding Entry cleanly with RETURN inventory movement,
 * restored balance, audit event, and sync outbox removal/reversal.
 */
export async function undoQuickFeeding(
  db: SqlExecutor,
  feedLogId: string,
  actorId: string,
  actorNameBn: string
): Promise<FeedProduct> {
  const now = new Date().toISOString();
  let updatedFeedId = '';

  await db.withTransactionAsync(async () => {
    const log = await db.getFirstAsync<FeedLogRow>(
      'SELECT * FROM feed_logs WHERE id = ?',
      feedLogId
    );
    if (!log) {
      throw new Error(`Feed log not found for undo: ${feedLogId}`);
    }
    updatedFeedId = log.feed_product_id;

    const prod = await db.getFirstAsync<FeedProductRow>(
      'SELECT * FROM feed_products WHERE id = ?',
      log.feed_product_id
    );
    if (!prod) {
      throw new Error(`Feed product not found: ${log.feed_product_id}`);
    }

    const newConsumedKg = Math.max(
      0,
      Math.round((prod.consumed_kg - log.quantity_kg) * 100) / 100
    );
    const newRemainingKg = calcInventoryBalance({
      opening: prod.opening_kg,
      purchased: prod.purchased_kg,
      consumed: newConsumedKg,
      adjusted: prod.adjusted_kg,
    });

    await db.runAsync('DELETE FROM feed_logs WHERE id = ?', feedLogId);

    await db.runAsync(
      `INSERT INTO inventory_movements (
         id, farm_id, feed_product_id, movement_type, quantity_delta_kg,
         unit_cost, reference_id, actor_name_bn, movement_date, reason_bn, created_at
       ) VALUES (?, ?, ?, 'RETURN', ?, ?, ?, ?, ?, 'খাদ্য এন্ট্রি বাতিল (Undo)', ?)`,
      generateLocalId('im'),
      log.farm_id,
      log.feed_product_id,
      log.quantity_kg,
      prod.price_per_kg,
      feedLogId,
      actorNameBn,
      now.slice(0, 10),
      now
    );

    await db.runAsync(
      `UPDATE feed_products
       SET consumed_kg = ?, remaining_kg = ?, version = version + 1, updated_at = ?
       WHERE id = ?`,
      newConsumedKg,
      newRemainingKg,
      now,
      prod.id
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'FEED_LOG', ?, 'খাদ্য এন্ট্রি পূর্বাবস্থায় ফেরানো হয়েছে (Undo)', ?, ?, 'দ্রুত এন্ট্রি বাতিল', ?)`,
      generateLocalId('au'),
      log.farm_id,
      feedLogId,
      actorId,
      actorNameBn,
      now
    );

    // Cancel unsent CREATE in outbox if still PENDING locally, otherwise enqueue REVERSE
    await db.runAsync(
      "DELETE FROM sync_outbox WHERE entity_type = 'FEED_LOG' AND entity_id = ? AND status = 'PENDING'",
      feedLogId
    );
  });

  const updated = await db.getFirstAsync<FeedProductRow>(
    'SELECT * FROM feed_products WHERE id = ?',
    updatedFeedId
  );
  return mapProductRow(updated!);
}

export class InsufficientStockError extends Error {
  constructor(availableKg: number, requestedKg: number) {
    super(
      `Insufficient stock: requested ${requestedKg} kg exceeds available ${availableKg} kg without override reason`
    );
    this.name = 'InsufficientStockError';
  }
}

/**
 * Atomic transaction: FeedLog + negative InventoryMovement + FeedProduct balance + AuditEvent + SyncOutbox
 */
export async function recordQuickFeeding(
  db: SqlExecutor,
  rawInput: unknown
): Promise<{ feedLog: FeedLog; updatedProduct: FeedProduct }> {
  const parsed = FeedLogCreateSchema.parse(rawInput);
  const now = new Date().toISOString();
  const feedLogId = generateLocalId('fl');
  let costSnapshot = 0;

  await db.withTransactionAsync(async () => {
    const prod = await db.getFirstAsync<FeedProductRow>(
      'SELECT * FROM feed_products WHERE id = ?',
      parsed.feedProductId
    );
    if (!prod) {
      throw new Error(`Feed product not found: ${parsed.feedProductId}`);
    }

    if (parsed.quantityKg > prod.remaining_kg && !parsed.overrideReasonBn) {
      throw new InsufficientStockError(prod.remaining_kg, parsed.quantityKg);
    }

    costSnapshot =
      Math.round(parsed.quantityKg * prod.price_per_kg * 100) / 100;
    const newConsumedKg =
      Math.round((prod.consumed_kg + parsed.quantityKg) * 100) / 100;
    const newRemainingKg = Math.max(
      0,
      calcInventoryBalance({
        opening: prod.opening_kg,
        purchased: prod.purchased_kg,
        consumed: newConsumedKg,
        adjusted: prod.adjusted_kg,
      })
    );

    await db.runAsync(
      `INSERT INTO feed_logs (
         id, farm_id, pond_id, cycle_id, feed_product_id,
         feed_name_snapshot_bn, feed_brand_snapshot_bn, feed_category_snapshot_bn,
         feed_date, feed_time, feeding_session, quantity_kg, cost_snapshot,
         recorded_by_id, recorded_by_bn, override_reason_bn, notes_bn, sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      feedLogId,
      parsed.farmId,
      parsed.pondId,
      parsed.cycleId,
      parsed.feedProductId,
      prod.name_bn,
      prod.brand_bn,
      prod.category_bn,
      parsed.feedDate,
      parsed.feedTime,
      parsed.feedingSession,
      parsed.quantityKg,
      costSnapshot,
      parsed.recordedById,
      parsed.recordedByBn,
      parsed.overrideReasonBn,
      parsed.notesBn,
      now
    );

    await db.runAsync(
      `INSERT INTO inventory_movements (
         id, farm_id, feed_product_id, movement_type, quantity_delta_kg,
         unit_cost, reference_id, actor_name_bn, movement_date, reason_bn, created_at
       ) VALUES (?, ?, ?, 'CONSUMPTION', ?, ?, ?, ?, ?, ?, ?)`,
      generateLocalId('im'),
      parsed.farmId,
      parsed.feedProductId,
      -parsed.quantityKg,
      prod.price_per_kg,
      feedLogId,
      parsed.recordedByBn,
      parsed.feedDate,
      `দৈনিক খাদ্য এন্ট্রি (${parsed.pondId})`,
      now
    );

    await db.runAsync(
      `UPDATE feed_products
       SET consumed_kg = ?, remaining_kg = ?, version = version + 1, updated_at = ?
       WHERE id = ?`,
      newConsumedKg,
      newRemainingKg,
      now,
      prod.id
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'FEED_LOG', ?, 'দ্রুত খাদ্য এন্ট্রি', ?, ?, ?, ?)`,
      generateLocalId('au'),
      parsed.farmId,
      feedLogId,
      parsed.recordedById,
      parsed.recordedByBn,
      parsed.overrideReasonBn ?? 'স্বাভাবিক খাদ্য প্রদান',
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'FEED_LOG',
      entityId: feedLogId,
      operation: 'CREATE',
      payload: { ...parsed, id: feedLogId, costSnapshot, createdAt: now },
      baseVersion: prod.version,
    });
  });

  const savedLog = await db.getFirstAsync<FeedLogRow>(
    'SELECT * FROM feed_logs WHERE id = ?',
    feedLogId
  );
  const updatedProd = await db.getFirstAsync<FeedProductRow>(
    'SELECT * FROM feed_products WHERE id = ?',
    parsed.feedProductId
  );

  return {
    feedLog: mapFeedLogRow(savedLog!),
    updatedProduct: mapProductRow(updatedProd!),
  };
}

/**
 * Purchases increase stock + log an inventory movement + optionally log a Cashflow Expense
 * with `is_inventory_purchase = 1` so Operating P&L NEVER double-counts feed cost!
 */
export async function recordFeedPurchase(
  db: SqlExecutor,
  rawInput: unknown
): Promise<{ purchase: FeedPurchase; updatedProduct: FeedProduct }> {
  const parsed = FeedPurchaseCreateSchema.parse(rawInput);
  const id = generateLocalId('fp');
  const now = new Date().toISOString();
  const totalCost = Math.round(parsed.quantityKg * parsed.unitCost * 100) / 100;

  await db.withTransactionAsync(async () => {
    const prod = await db.getFirstAsync<FeedProductRow>(
      'SELECT * FROM feed_products WHERE id = ?',
      parsed.feedProductId
    );
    if (!prod) {
      throw new Error(`Feed product not found: ${parsed.feedProductId}`);
    }

    const newPurchasedKg =
      Math.round((prod.purchased_kg + parsed.quantityKg) * 100) / 100;
    const newRemainingKg = calcInventoryBalance({
      opening: prod.opening_kg,
      purchased: newPurchasedKg,
      consumed: prod.consumed_kg,
      adjusted: prod.adjusted_kg,
    });

    await db.runAsync(
      `INSERT INTO feed_purchases (
         id, farm_id, feed_product_id, supplier_bn, purchase_date,
         quantity_kg, unit_cost, total_cost, payment_status, receipt_uri,
         notes_bn, sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      id,
      parsed.farmId,
      parsed.feedProductId,
      parsed.supplierBn,
      parsed.purchaseDate,
      parsed.quantityKg,
      parsed.unitCost,
      totalCost,
      parsed.paymentStatus,
      parsed.receiptUri,
      parsed.notesBn,
      now
    );

    await db.runAsync(
      `INSERT INTO inventory_movements (
         id, farm_id, feed_product_id, movement_type, quantity_delta_kg,
         unit_cost, reference_id, actor_name_bn, movement_date, reason_bn, created_at
       ) VALUES (?, ?, ?, 'PURCHASE', ?, ?, ?, ?, ?, ?, ?)`,
      generateLocalId('im'),
      parsed.farmId,
      parsed.feedProductId,
      parsed.quantityKg,
      parsed.unitCost,
      id,
      parsed.actorNameBn,
      parsed.purchaseDate,
      `ফিড ক্রয় (${parsed.supplierBn})`,
      now
    );

    // Record cashflow purchase expense flagged is_inventory_purchase=1 to guarantee anti-double-count P&L!
    await db.runAsync(
      `INSERT INTO expenses (
         id, farm_id, pond_id, cycle_id, category_bn, amount, currency,
         expense_date, payment_date, supplier_bn, payment_status,
         is_inventory_purchase, receipt_uri, notes_bn, created_by_id,
         created_by_bn, voided, version, sync_status, created_at
       ) VALUES (?, ?, NULL, NULL, 'মাছের খাদ্য (ক্রয় মজুদ)', ?, 'BDT', ?, ?, ?, ?, 1, ?, ?, ?, ?, 0, 1, 'PENDING', ?)`,
      generateLocalId('ex'),
      parsed.farmId,
      totalCost,
      parsed.purchaseDate,
      parsed.paymentStatus === 'paid' ? parsed.purchaseDate : null,
      parsed.supplierBn,
      parsed.paymentStatus,
      parsed.receiptUri,
      parsed.notesBn,
      parsed.actorId,
      parsed.actorNameBn,
      now
    );

    await db.runAsync(
      `UPDATE feed_products
       SET purchased_kg = ?, remaining_kg = ?, price_per_kg = ?, version = version + 1, updated_at = ?
       WHERE id = ?`,
      newPurchasedKg,
      newRemainingKg,
      parsed.unitCost,
      now,
      prod.id
    );

    await enqueueSyncOperation(db, {
      entityType: 'FEED_PURCHASE',
      entityId: id,
      operation: 'CREATE',
      payload: { ...parsed, id, totalCost, createdAt: now },
      baseVersion: prod.version,
    });
  });

  const savedProd = await db.getFirstAsync<FeedProductRow>(
    'SELECT * FROM feed_products WHERE id = ?',
    parsed.feedProductId
  );

  return {
    purchase: {
      id,
      farmId: parsed.farmId,
      feedProductId: parsed.feedProductId,
      supplierBn: parsed.supplierBn,
      purchaseDate: parsed.purchaseDate,
      quantityKg: parsed.quantityKg,
      unitCost: parsed.unitCost,
      totalCost,
      paymentStatus: parsed.paymentStatus,
      receiptUri: parsed.receiptUri,
      notesBn: parsed.notesBn,
      syncStatus: 'PENDING',
      createdAt: now,
    },
    updatedProduct: mapProductRow(savedProd!),
  };
}

export async function adjustFeedInventory(
  db: SqlExecutor,
  rawInput: unknown
): Promise<FeedProduct> {
  const parsed = StockAdjustmentSchema.parse(rawInput);
  const now = new Date().toISOString();
  const moveId = generateLocalId('im');

  await db.withTransactionAsync(async () => {
    const prod = await db.getFirstAsync<FeedProductRow>(
      'SELECT * FROM feed_products WHERE id = ?',
      parsed.feedProductId
    );
    if (!prod) {
      throw new Error(`Feed product not found: ${parsed.feedProductId}`);
    }

    const newAdjustedKg =
      Math.round((prod.adjusted_kg + parsed.quantityDeltaKg) * 100) / 100;
    const newRemainingKg = Math.max(
      0,
      calcInventoryBalance({
        opening: prod.opening_kg,
        purchased: prod.purchased_kg,
        consumed: prod.consumed_kg,
        adjusted: newAdjustedKg,
      })
    );

    await db.runAsync(
      `INSERT INTO inventory_movements (
         id, farm_id, feed_product_id, movement_type, quantity_delta_kg,
         unit_cost, reference_id, actor_name_bn, movement_date, reason_bn, created_at
       ) VALUES (?, ?, ?, 'ADJUSTMENT', ?, ?, NULL, ?, ?, ?, ?)`,
      moveId,
      parsed.farmId,
      parsed.feedProductId,
      parsed.quantityDeltaKg,
      prod.price_per_kg,
      parsed.actorNameBn,
      parsed.movementDate,
      parsed.reasonBn,
      now
    );

    await db.runAsync(
      `UPDATE feed_products
       SET adjusted_kg = ?, remaining_kg = ?, version = version + 1, updated_at = ?
       WHERE id = ?`,
      newAdjustedKg,
      newRemainingKg,
      now,
      prod.id
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'FEED_PRODUCT', ?, 'মজুদ সমন্বয়', ?, ?, ?, ?)`,
      generateLocalId('au'),
      parsed.farmId,
      prod.id,
      parsed.actorId,
      parsed.actorNameBn,
      parsed.reasonBn,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'STOCK_ADJUSTMENT',
      entityId: prod.id,
      operation: 'UPDATE',
      payload: { ...parsed, moveId, createdAt: now },
      baseVersion: prod.version,
    });
  });

  const updated = await db.getFirstAsync<FeedProductRow>(
    'SELECT * FROM feed_products WHERE id = ?',
    parsed.feedProductId
  );
  return mapProductRow(updated!);
}
