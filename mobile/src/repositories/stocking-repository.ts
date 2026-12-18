import { generateLocalId, type SqlExecutor } from '@/database/types';
import {
  calcInitialBiomassKg,
  normalizeWeightToGrams,
} from '@/domain/aquaculture';
import { FishTransferCreateSchema, StockingEventCreateSchema } from '@/domain/schemas';
import { enqueueSyncOperation } from '@/sync/outbox-engine';
import type { FishTransfer, StockingEvent } from '@/types/domain';

interface StockingRow {
  id: string;
  farm_id: string;
  pond_id: string;
  cycle_id: string;
  species_id: string | null;
  species_bn: string;
  hatchery_bn: string;
  stocking_date: string;
  fingerling_count: number;
  avg_initial_weight: number;
  weight_unit: StockingEvent['weightUnit'];
  avg_initial_weight_g: number;
  initial_biomass_kg: number;
  unit_price: number;
  total_cost: number;
  receipt_uri: string | null;
  notes_bn: string;
  sync_status: StockingEvent['syncStatus'];
  created_at: string;
}

function mapStockingRow(r: StockingRow): StockingEvent {
  return {
    id: r.id,
    farmId: r.farm_id,
    pondId: r.pond_id,
    cycleId: r.cycle_id,
    speciesId: r.species_id,
    speciesBn: r.species_bn,
    hatcheryBn: r.hatchery_bn,
    stockingDate: r.stocking_date,
    fingerlingCount: r.fingerling_count,
    avgInitialWeight: r.avg_initial_weight,
    weightUnit: r.weight_unit,
    avgInitialWeightG: r.avg_initial_weight_g,
    initialBiomassKg: r.initial_biomass_kg,
    unitPrice: r.unit_price,
    totalCost: r.total_cost,
    receiptUri: r.receipt_uri,
    notesBn: r.notes_bn,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  };
}

export async function listStockingEventsByCycle(
  db: SqlExecutor,
  cycleId: string
): Promise<StockingEvent[]> {
  const rows = await db.getAllAsync<StockingRow>(
    'SELECT * FROM stocking_events WHERE cycle_id = ? ORDER BY stocking_date DESC, created_at DESC',
    cycleId
  );
  return rows.map(mapStockingRow);
}

export async function listStockingEventsByPond(
  db: SqlExecutor,
  pondId: string
): Promise<StockingEvent[]> {
  const rows = await db.getAllAsync<StockingRow>(
    'SELECT * FROM stocking_events WHERE pond_id = ? ORDER BY stocking_date DESC, created_at DESC',
    pondId
  );
  return rows.map(mapStockingRow);
}

export async function listFishTransfersByFarm(
  db: SqlExecutor,
  farmId: string
): Promise<FishTransfer[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    from_pond_id: string;
    to_pond_id: string;
    from_cycle_id: string;
    to_cycle_id: string;
    species_bn: string;
    transfer_date: string;
    fish_count: number;
    estimated_weight_kg: number;
    actor_name_bn: string;
    notes_bn: string;
    sync_status: FishTransfer['syncStatus'];
    created_at: string;
  }>(
    'SELECT * FROM fish_transfers WHERE farm_id = ? ORDER BY transfer_date DESC, created_at DESC',
    farmId
  );
  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    fromPondId: r.from_pond_id,
    toPondId: r.to_pond_id,
    fromCycleId: r.from_cycle_id,
    toCycleId: r.to_cycle_id,
    speciesBn: r.species_bn,
    transferDate: r.transfer_date,
    fishCount: r.fish_count,
    estimatedWeightKg: r.estimated_weight_kg,
    actorNameBn: r.actor_name_bn,
    notesBn: r.notes_bn,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));
}

export async function recordStockingEvent(
  db: SqlExecutor,
  rawInput: unknown
): Promise<StockingEvent> {
  const parsed = StockingEventCreateSchema.parse(rawInput);
  const id = generateLocalId('se');
  const now = new Date().toISOString();
  const avgWeightG = normalizeWeightToGrams(
    parsed.avgInitialWeight,
    parsed.weightUnit
  );
  const initialBiomassKg = calcInitialBiomassKg(
    parsed.fingerlingCount,
    parsed.avgInitialWeight,
    parsed.weightUnit
  );
  const totalCost =
    Math.round(parsed.fingerlingCount * parsed.unitPrice * 100) / 100;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO stocking_events (
         id, farm_id, pond_id, cycle_id, species_id, species_bn, hatchery_bn,
         stocking_date, fingerling_count, avg_initial_weight, weight_unit,
         avg_initial_weight_g, initial_biomass_kg, unit_price, total_cost,
         receipt_uri, notes_bn, sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      id,
      parsed.farmId,
      parsed.pondId,
      parsed.cycleId,
      parsed.speciesId,
      parsed.speciesBn,
      parsed.hatcheryBn,
      parsed.stockingDate,
      parsed.fingerlingCount,
      parsed.avgInitialWeight,
      parsed.weightUnit,
      avgWeightG,
      initialBiomassKg,
      parsed.unitPrice,
      totalCost,
      parsed.receiptUri,
      parsed.notesBn,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'STOCKING_EVENT',
      entityId: id,
      operation: 'CREATE',
      payload: {
        ...parsed,
        id,
        avgInitialWeightG: avgWeightG,
        initialBiomassKg,
        totalCost,
        createdAt: now,
      },
    });
  });

  const saved = await db.getFirstAsync<StockingRow>(
    'SELECT * FROM stocking_events WHERE id = ?',
    id
  );
  return mapStockingRow(saved!);
}

export async function recordFishTransfer(
  db: SqlExecutor,
  rawInput: unknown
): Promise<FishTransfer> {
  const input = FishTransferCreateSchema.parse(rawInput);
  const id = generateLocalId('tr');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO fish_transfers (
         id, farm_id, from_pond_id, to_pond_id, from_cycle_id, to_cycle_id,
         species_bn, transfer_date, fish_count, estimated_weight_kg,
         actor_name_bn, notes_bn, sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      id,
      input.farmId,
      input.fromPondId,
      input.toPondId,
      input.fromCycleId,
      input.toCycleId,
      input.speciesBn,
      input.transferDate,
      input.fishCount,
      input.estimatedWeightKg,
      input.actorNameBn,
      input.notesBn,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'FISH_TRANSFER',
      entityId: id,
      operation: 'TRANSFER',
      payload: { ...input, id, createdAt: now },
    });
  });

  return {
    ...input,
    id,
    syncStatus: 'PENDING',
    createdAt: now,
  };
}
