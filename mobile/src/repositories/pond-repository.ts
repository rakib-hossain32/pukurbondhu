import { generateLocalId, type SqlExecutor } from '@/database/types';
import { convertArea } from '@/domain/area';
import {
  CultureCycleCreateSchema,
  PondCreateSchema,
  PondUpdateSchema,
} from '@/domain/schemas';
import { assertRoleCanAccessDomain, type PondWithRuntimeContext } from '@/domain/ponds';
import { enqueueSyncOperation } from '@/sync/outbox-engine';
import type {
  CultureCycle,
  Pond,
  Species,
  UserRole,
  WaterQualityLog,
} from '@/types/domain';

interface PondRow {
  id: string;
  farm_id: string;
  name_bn: string;
  name_en: string;
  area_value: number;
  area_unit: Pond['areaUnit'];
  area_decimal: number;
  water_depth_ft: number | null;
  pond_type_bn: string;
  culture_system_bn: string;
  location_bn: string;
  image_uri: string | null;
  status: 'ACTIVE' | 'ARCHIVED';
  version: number;
  sync_status: Pond['syncStatus'];
  created_at: string;
  updated_at: string;
}

interface CycleRow {
  id: string;
  pond_id: string;
  name_bn: string;
  culture_method_bn: string;
  species_ids_json: string;
  species_bn: string;
  species_en: string;
  responsible_member_id: string | null;
  responsible_manager_bn: string;
  start_date: string;
  expected_end_date: string | null;
  actual_end_date: string | null;
  status: 'ACTIVE' | 'CLOSED';
  notes_bn: string;
  version: number;
  sync_status: CultureCycle['syncStatus'];
  created_at: string;
  updated_at: string;
}

function mapPondRow(r: PondRow): Pond {
  return {
    id: r.id,
    farmId: r.farm_id,
    nameBn: r.name_bn,
    nameEn: r.name_en,
    areaValue: r.area_value,
    areaUnit: r.area_unit,
    areaDecimal: r.area_decimal,
    waterDepthFt: r.water_depth_ft,
    pondTypeBn: r.pond_type_bn,
    cultureSystemBn: r.culture_system_bn,
    locationBn: r.location_bn,
    imageUri: r.image_uri,
    status: r.status,
    version: r.version,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapCycleRow(r: CycleRow): CultureCycle {
  let speciesIds: string[] = [];
  try {
    speciesIds = JSON.parse(r.species_ids_json || '[]');
  } catch {
    speciesIds = [];
  }
  return {
    id: r.id,
    pondId: r.pond_id,
    nameBn: r.name_bn,
    cultureMethodBn: r.culture_method_bn,
    speciesIds,
    speciesBn: r.species_bn,
    speciesEn: r.species_en,
    responsibleMemberId: r.responsible_member_id,
    responsibleManagerBn: r.responsible_manager_bn,
    startDate: r.start_date,
    expectedEndDate: r.expected_end_date,
    actualEndDate: r.actual_end_date,
    status: r.status,
    notesBn: r.notes_bn,
    version: r.version,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function listPondsByFarm(
  db: SqlExecutor,
  farmId: string,
  role: UserRole = 'owner',
  memberId: string = 'm-3'
): Promise<Pond[]> {
  if (role === 'worker') {
    const scopedRows = await db.getAllAsync<PondRow>(
      `SELECT p.* FROM ponds p
       INNER JOIN member_pond_scope mps ON mps.pond_id = p.id
       WHERE p.farm_id = ? AND p.status = 'ACTIVE' AND mps.member_id = ?
       ORDER BY p.id ASC`,
      farmId,
      memberId
    );
    return scopedRows.map(mapPondRow);
  }

  const rows = await db.getAllAsync<PondRow>(
    "SELECT * FROM ponds WHERE farm_id = ? AND status = 'ACTIVE' ORDER BY id ASC",
    farmId
  );
  return rows.map(mapPondRow);
}

export interface PondRuntimeListItem extends PondWithRuntimeContext {
  todayFeedKg: number;
  latestActivityBn: string;
}

export async function getPondById(
  db: SqlExecutor,
  pondId: string
): Promise<Pond | null> {
  const row = await db.getFirstAsync<PondRow>(
    'SELECT * FROM ponds WHERE id = ?',
    pondId
  );
  return row ? mapPondRow(row) : null;
}

export async function listSpecies(db: SqlExecutor): Promise<Species[]> {
  const rows = await db.getAllAsync<{
    id: string;
    code: string;
    name_bn: string;
    name_en: string;
    scientific_name: string;
    category: Species['category'];
    status: 'ACTIVE' | 'ARCHIVED';
  }>("SELECT * FROM species WHERE status = 'ACTIVE' ORDER BY id ASC");

  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    nameBn: r.name_bn,
    nameEn: r.name_en,
    scientificName: r.scientific_name,
    category: r.category,
    status: r.status,
  }));
}

export async function listPondEntriesWithContext(
  db: SqlExecutor,
  farmId: string,
  role: UserRole = 'owner',
  memberId: string = 'm-3',
  todayDate: string = new Date().toISOString().slice(0, 10)
): Promise<PondRuntimeListItem[]> {
  const ponds = await listPondsByFarm(db, farmId, role, memberId);
  if (ponds.length === 0) return [];

  const [cycles, waterRows, feedRows] = await Promise.all([
    db.getAllAsync<CycleRow>(
      "SELECT * FROM culture_cycles WHERE status = 'ACTIVE' ORDER BY start_date DESC"
    ),
    db.getAllAsync<{
      id: string;
      farm_id: string;
      pond_id: string;
      cycle_id: string | null;
      measured_at: string;
      ph: number | null;
      dissolved_oxygen_mg_l: number | null;
      temp_celsius: number | null;
      ammonia_mg_l: number | null;
      alkalinity_mg_l: number | null;
      transparency_cm: number | null;
      method_bn: string;
      device_bn: string;
      calibrated: number;
      flag_status: 'normal' | 'warning' | 'critical';
      photo_uri: string | null;
      notes_bn: string;
      recorded_by_bn: string;
      sync_status: WaterQualityLog['syncStatus'];
      created_at: string;
    }>(
      'SELECT * FROM water_quality_logs WHERE farm_id = ? ORDER BY measured_at DESC, created_at DESC',
      farmId
    ),
    db.getAllAsync<{
      pond_id: string;
      feed_date: string;
      feed_time: string;
      feed_name_snapshot_bn: string;
      quantity_kg: number;
    }>(
      'SELECT pond_id, feed_date, feed_time, feed_name_snapshot_bn, quantity_kg FROM feed_logs WHERE farm_id = ? ORDER BY feed_date DESC, created_at DESC',
      farmId
    ),
  ]);

  const activeCycleByPond = new Map<string, CultureCycle>();
  for (const c of cycles) {
    if (!activeCycleByPond.has(c.pond_id)) {
      activeCycleByPond.set(c.pond_id, mapCycleRow(c));
    }
  }

  const latestWaterByPond = new Map<string, WaterQualityLog>();
  for (const w of waterRows) {
    if (!latestWaterByPond.has(w.pond_id)) {
      latestWaterByPond.set(w.pond_id, {
        id: w.id,
        farmId: w.farm_id,
        pondId: w.pond_id,
        cycleId: w.cycle_id,
        measuredAt: w.measured_at,
        ph: w.ph,
        dissolvedOxygenMgL: w.dissolved_oxygen_mg_l,
        tempCelsius: w.temp_celsius,
        ammoniaMgL: w.ammonia_mg_l,
        alkalinityMgL: w.alkalinity_mg_l,
        transparencyCm: w.transparency_cm,
        methodBn: w.method_bn,
        deviceBn: w.device_bn,
        calibrated: Boolean(w.calibrated),
        flagStatus: w.flag_status,
        photoUri: w.photo_uri,
        notesBn: w.notes_bn,
        recordedByBn: w.recorded_by_bn,
        syncStatus: w.sync_status,
        createdAt: w.created_at,
      });
    }
  }

  return ponds.map((pond) => {
    const activeCycle = activeCycleByPond.get(pond.id) ?? null;
    const latestWater = latestWaterByPond.get(pond.id) ?? null;
    const pondFeeds = feedRows.filter((f) => f.pond_id === pond.id);
    const refDate = pondFeeds.some((f) => f.feed_date === todayDate)
      ? todayDate
      : pondFeeds[0]?.feed_date ?? todayDate;
    const dayFeeds = pondFeeds.filter((f) => f.feed_date === refDate && f.quantity_kg < 500);
    const todayFeedKg =
      Math.round(dayFeeds.reduce((sum, f) => sum + Number(f.quantity_kg || 0), 0) * 10) / 10;

    let latestActivityBn = 'এখনো কোনো কার্যক্রম রেকর্ড হয়নি';
    if (
      latestWater &&
      (latestWater.flagStatus === 'warning' ||
        latestWater.flagStatus === 'critical' ||
        (latestWater.dissolvedOxygenMgL !== null && latestWater.dissolvedOxygenMgL < 4.5))
    ) {
      latestActivityBn = `সর্বশেষ পানি পরীক্ষা · DO ${latestWater.dissolvedOxygenMgL ?? '--'} mg/L`;
    } else if (dayFeeds.length > 0) {
      const last = dayFeeds[0];
      latestActivityBn = `${last.feed_time} · ${last.quantity_kg} কেজি ${last.feed_name_snapshot_bn}`;
    } else if (!activeCycle) {
      latestActivityBn = 'নতুন চাষ চক্র শুরু করার জন্য প্রস্তুত';
    }

    return {
      pond,
      activeCycle,
      latestWater,
      todayFeedKg,
      latestActivityBn,
    };
  });
}

export async function updatePond(
  db: SqlExecutor,
  role: UserRole,
  pondId: string,
  rawInput: unknown,
  options: { bighaDecimal?: number; actorId?: string } = {}
): Promise<Pond> {
  if (role === 'worker' || role === 'accountant') {
    assertRoleCanAccessDomain(role, 'pond_archive');
  }
  const parsed = PondUpdateSchema.parse(rawInput);
  const now = new Date().toISOString();
  const areaDecimal = convertArea(
    parsed.areaValue,
    parsed.areaUnit,
    'decimal',
    options.bighaDecimal ?? 33
  );

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<PondRow>(
      'SELECT * FROM ponds WHERE id = ?',
      pondId
    );
    if (!existing) {
      throw new Error(`Pond not found: ${pondId}`);
    }

    await db.runAsync(
      `UPDATE ponds
       SET name_bn = ?, name_en = ?, area_value = ?, area_unit = ?, area_decimal = ?,
           water_depth_ft = ?, pond_type_bn = ?, culture_system_bn = ?, location_bn = ?,
           image_uri = ?, version = version + 1, sync_status = 'PENDING', updated_at = ?
       WHERE id = ?`,
      parsed.nameBn,
      parsed.nameEn || parsed.nameBn,
      parsed.areaValue,
      parsed.areaUnit,
      areaDecimal,
      parsed.waterDepthFt,
      parsed.pondTypeBn,
      parsed.cultureSystemBn,
      parsed.locationBn,
      parsed.imageUri,
      now,
      pondId
    );

    await enqueueSyncOperation(db, {
      entityType: 'POND',
      entityId: pondId,
      operation: 'UPDATE',
      payload: { ...parsed, pondId, areaDecimal, updatedAt: now },
      baseVersion: existing.version,
    });
  });

  const saved = await db.getFirstAsync<PondRow>('SELECT * FROM ponds WHERE id = ?', pondId);
  return mapPondRow(saved!);
}

export async function archivePond(
  db: SqlExecutor,
  role: UserRole,
  pondId: string,
  actorId: string = 'user-local',
  actorNameBn: string = 'খামার মালিক'
): Promise<void> {
  assertRoleCanAccessDomain(role, 'pond_archive');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<PondRow>(
      'SELECT * FROM ponds WHERE id = ?',
      pondId
    );
    if (!existing) {
      throw new Error(`Pond not found: ${pondId}`);
    }

    await db.runAsync(
      "UPDATE ponds SET status = 'ARCHIVED', version = version + 1, sync_status = 'PENDING', updated_at = ? WHERE id = ?",
      now,
      pondId
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'POND', ?, 'পুকুর আর্কাইভ করা হয়েছে', ?, ?, 'ব্যবস্থাপকের অনুরোধে আর্কাইভ', ?)`,
      generateLocalId('au'),
      existing.farm_id,
      pondId,
      actorId,
      actorNameBn,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'POND',
      entityId: pondId,
      operation: 'ARCHIVE',
      payload: { pondId, farmId: existing.farm_id, status: 'ARCHIVED', updatedAt: now },
      baseVersion: existing.version,
    });
  });
}

export async function createPond(
  db: SqlExecutor,
  role: UserRole,
  rawInput: unknown,
  options: { bighaDecimal?: number; actorId?: string; farmOutboxId?: string | null } = {}
): Promise<Pond> {
  if (role === 'worker' || role === 'accountant') {
    assertRoleCanAccessDomain(role, 'pond_archive');
  }

  const parsed = PondCreateSchema.parse(rawInput);
  const id = parsed.id ?? generateLocalId('pond');
  const now = new Date().toISOString();
  const areaDecimal = convertArea(
    parsed.areaValue,
    parsed.areaUnit,
    'decimal',
    options.bighaDecimal ?? 33
  );

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO ponds (
         id, farm_id, name_bn, name_en, area_value, area_unit, area_decimal,
         water_depth_ft, pond_type_bn, culture_system_bn, location_bn, image_uri,
         status, version, sync_status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 1, 'PENDING', ?, ?)`,
      id,
      parsed.farmId,
      parsed.nameBn,
      parsed.nameEn || parsed.nameBn,
      parsed.areaValue,
      parsed.areaUnit,
      areaDecimal,
      parsed.waterDepthFt,
      parsed.pondTypeBn,
      parsed.cultureSystemBn,
      parsed.locationBn,
      parsed.imageUri,
      now,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'POND',
      entityId: id,
      operation: 'CREATE',
      dependsOnId: options.farmOutboxId ?? null,
      payload: { ...parsed, id, areaDecimal, createdAt: now },
      baseVersion: 1,
    });
  });

  const saved = await db.getFirstAsync<PondRow>('SELECT * FROM ponds WHERE id = ?', id);
  return mapPondRow(saved!);
}

export async function listCyclesByPond(
  db: SqlExecutor,
  pondId: string
): Promise<CultureCycle[]> {
  const rows = await db.getAllAsync<CycleRow>(
    'SELECT * FROM culture_cycles WHERE pond_id = ? ORDER BY start_date DESC',
    pondId
  );
  return rows.map(mapCycleRow);
}

export async function createCultureCycle(
  db: SqlExecutor,
  role: UserRole,
  rawInput: unknown
): Promise<CultureCycle> {
  if (role === 'worker' || role === 'accountant') {
    assertRoleCanAccessDomain(role, 'pond_archive');
  }
  const parsed = CultureCycleCreateSchema.parse(rawInput);
  const id = parsed.id ?? generateLocalId('cycle');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO culture_cycles (
         id, pond_id, name_bn, culture_method_bn, species_ids_json,
         species_bn, species_en, responsible_member_id, responsible_manager_bn,
         start_date, expected_end_date, actual_end_date, status, notes_bn,
         version, sync_status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'ACTIVE', ?, 1, 'PENDING', ?, ?)`,
      id,
      parsed.pondId,
      parsed.nameBn,
      parsed.cultureMethodBn,
      JSON.stringify(parsed.speciesIds),
      parsed.speciesBn,
      parsed.speciesEn || parsed.speciesBn,
      parsed.responsibleMemberId,
      parsed.responsibleManagerBn,
      parsed.startDate,
      parsed.expectedEndDate,
      parsed.notesBn,
      now,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'CULTURE_CYCLE',
      entityId: id,
      operation: 'CREATE',
      payload: { ...parsed, id, createdAt: now },
      baseVersion: 1,
    });
  });

  const saved = await db.getFirstAsync<CycleRow>(
    'SELECT * FROM culture_cycles WHERE id = ?',
    id
  );
  return mapCycleRow(saved!);
}

export async function closeCultureCycle(
  db: SqlExecutor,
  cycleId: string,
  actualEndDate: string,
  actorId: string,
  actorNameBn: string,
  farmId: string
): Promise<void> {
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "UPDATE culture_cycles SET status = 'CLOSED', actual_end_date = ?, version = version + 1, sync_status = 'PENDING', updated_at = ? WHERE id = ?",
      actualEndDate,
      now,
      cycleId
    );
    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'CULTURE_CYCLE', ?, 'চাষ চক্র সমাপ্ত', ?, ?, ?, ?)`,
      generateLocalId('au'),
      farmId,
      cycleId,
      actorId,
      actorNameBn,
      `সমাপ্তির তারিখ: ${actualEndDate}`,
      now
    );
    await enqueueSyncOperation(db, {
      entityType: 'CULTURE_CYCLE',
      entityId: cycleId,
      operation: 'CLOSE_CYCLE',
      payload: { cycleId, actualEndDate, status: 'CLOSED', updatedAt: now },
    });
  });
}
