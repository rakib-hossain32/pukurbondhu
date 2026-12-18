import { generateLocalId, type SqlExecutor } from '@/database/types';
import {
  calcEstimatedStandingBiomassKg,
  calcEstimatedSurvivingCount,
  evaluateWaterQualityFlag,
} from '@/domain/aquaculture';
import {
  GrowthSampleCreateSchema,
  MortalityCreateSchema,
  WaterQualityCreateSchema,
} from '@/domain/schemas';
import { enqueueSyncOperation } from '@/sync/outbox-engine';
import type { GrowthSample, MortalityLog, WaterQualityLog } from '@/types/domain';

export async function recordWaterQualityLog(
  db: SqlExecutor,
  rawInput: unknown
): Promise<WaterQualityLog> {
  const parsed = WaterQualityCreateSchema.parse(rawInput);
  const id = generateLocalId('wl');
  const now = new Date().toISOString();
  const flagStatus = evaluateWaterQualityFlag({
    dissolvedOxygenMgL: parsed.dissolvedOxygenMgL,
    ammoniaMgL: parsed.ammoniaMgL,
    ph: parsed.ph,
  });

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO water_quality_logs (
         id, farm_id, pond_id, cycle_id, measured_at, ph, dissolved_oxygen_mg_l,
         temp_celsius, ammonia_mg_l, alkalinity_mg_l, transparency_cm,
         method_bn, device_bn, calibrated, flag_status, photo_uri, notes_bn,
         recorded_by_bn, sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      id,
      parsed.farmId,
      parsed.pondId,
      parsed.cycleId,
      parsed.measuredAt,
      parsed.ph,
      parsed.dissolvedOxygenMgL,
      parsed.tempCelsius,
      parsed.ammoniaMgL,
      parsed.alkalinityMgL,
      parsed.transparencyCm,
      parsed.methodBn,
      parsed.deviceBn,
      parsed.calibrated ? 1 : 0,
      flagStatus,
      parsed.photoUri,
      parsed.notesBn,
      parsed.recordedByBn,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'WATER_QUALITY_LOG',
      entityId: id,
      operation: 'CREATE',
      payload: { ...parsed, id, flagStatus, createdAt: now },
    });
  });

  return {
    id,
    farmId: parsed.farmId,
    pondId: parsed.pondId,
    cycleId: parsed.cycleId,
    measuredAt: parsed.measuredAt,
    ph: parsed.ph,
    dissolvedOxygenMgL: parsed.dissolvedOxygenMgL,
    tempCelsius: parsed.tempCelsius,
    ammoniaMgL: parsed.ammoniaMgL,
    alkalinityMgL: parsed.alkalinityMgL,
    transparencyCm: parsed.transparencyCm,
    methodBn: parsed.methodBn,
    deviceBn: parsed.deviceBn,
    calibrated: parsed.calibrated,
    flagStatus,
    photoUri: parsed.photoUri,
    notesBn: parsed.notesBn,
    recordedByBn: parsed.recordedByBn,
    syncStatus: 'PENDING',
    createdAt: now,
  };
}

export async function listWaterLogsByPond(
  db: SqlExecutor,
  pondId: string
): Promise<WaterQualityLog[]> {
  const rows = await db.getAllAsync<{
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
    'SELECT * FROM water_quality_logs WHERE pond_id = ? ORDER BY measured_at DESC, created_at DESC',
    pondId
  );

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    pondId: r.pond_id,
    cycleId: r.cycle_id,
    measuredAt: r.measured_at,
    ph: r.ph,
    dissolvedOxygenMgL: r.dissolved_oxygen_mg_l,
    tempCelsius: r.temp_celsius,
    ammoniaMgL: r.ammonia_mg_l,
    alkalinityMgL: r.alkalinity_mg_l,
    transparencyCm: r.transparency_cm,
    methodBn: r.method_bn,
    deviceBn: r.device_bn,
    calibrated: Boolean(r.calibrated),
    flagStatus: r.flag_status,
    photoUri: r.photo_uri,
    notesBn: r.notes_bn,
    recordedByBn: r.recorded_by_bn,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));
}

export async function recordMortalityLog(
  db: SqlExecutor,
  rawInput: unknown
): Promise<MortalityLog> {
  const parsed = MortalityCreateSchema.parse(rawInput);
  const id = generateLocalId('ml');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO mortality_logs (
         id, farm_id, pond_id, cycle_id, recorded_date, recorded_time,
         species_bn, mortality_count, estimated_weight_kg, symptoms_bn,
         fish_behaviour_bn, action_taken_bn, consulted_officer,
         non_diagnostic_disclaimer_accepted, photo_uri, recorded_by_bn,
         sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      id,
      parsed.farmId,
      parsed.pondId,
      parsed.cycleId,
      parsed.recordedDate,
      parsed.recordedTime,
      parsed.speciesBn,
      parsed.mortalityCount,
      parsed.estimatedWeightKg,
      parsed.symptomsBn,
      parsed.fishBehaviourBn,
      parsed.actionTakenBn,
      parsed.consultedOfficer ? 1 : 0,
      parsed.nonDiagnosticDisclaimerAccepted ? 1 : 0,
      parsed.photoUri,
      parsed.recordedByBn,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'MORTALITY_LOG',
      entityId: id,
      operation: 'CREATE',
      payload: { ...parsed, id, createdAt: now },
    });
  });

  return {
    id,
    farmId: parsed.farmId,
    pondId: parsed.pondId,
    cycleId: parsed.cycleId,
    recordedDate: parsed.recordedDate,
    recordedTime: parsed.recordedTime,
    speciesBn: parsed.speciesBn,
    mortalityCount: parsed.mortalityCount,
    estimatedWeightKg: parsed.estimatedWeightKg,
    symptomsBn: parsed.symptomsBn,
    fishBehaviourBn: parsed.fishBehaviourBn,
    actionTakenBn: parsed.actionTakenBn,
    consultedOfficer: parsed.consultedOfficer,
    nonDiagnosticDisclaimerAccepted: parsed.nonDiagnosticDisclaimerAccepted,
    photoUri: parsed.photoUri,
    recordedByBn: parsed.recordedByBn,
    syncStatus: 'PENDING',
    createdAt: now,
  };
}

export async function listMortalityLogsByCycle(
  db: SqlExecutor,
  cycleId: string
): Promise<MortalityLog[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    pond_id: string;
    cycle_id: string;
    recorded_date: string;
    recorded_time: string;
    species_bn: string;
    mortality_count: number;
    estimated_weight_kg: number | null;
    symptoms_bn: string;
    fish_behaviour_bn: string;
    action_taken_bn: string;
    consulted_officer: number;
    non_diagnostic_disclaimer_accepted: number;
    photo_uri: string | null;
    recorded_by_bn: string;
    sync_status: MortalityLog['syncStatus'];
    created_at: string;
  }>(
    'SELECT * FROM mortality_logs WHERE cycle_id = ? ORDER BY recorded_date DESC',
    cycleId
  );

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    pondId: r.pond_id,
    cycleId: r.cycle_id,
    recordedDate: r.recorded_date,
    recordedTime: r.recorded_time,
    speciesBn: r.species_bn,
    mortalityCount: r.mortality_count,
    estimatedWeightKg: r.estimated_weight_kg,
    symptomsBn: r.symptoms_bn,
    fishBehaviourBn: r.fish_behaviour_bn,
    actionTakenBn: r.action_taken_bn,
    consultedOfficer: Boolean(r.consulted_officer),
    nonDiagnosticDisclaimerAccepted: Boolean(r.non_diagnostic_disclaimer_accepted),
    photoUri: r.photo_uri,
    recordedByBn: r.recorded_by_bn,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));
}

export async function recordGrowthSample(
  db: SqlExecutor,
  rawInput: unknown
): Promise<GrowthSample> {
  const parsed = GrowthSampleCreateSchema.parse(rawInput);
  const id = generateLocalId('gs');
  const now = new Date().toISOString();
  const avgWeightG =
    Math.round(((parsed.totalSampleWeightKg * 1000) / parsed.sampleCount) * 10) /
    10;

  let prevAvgWeightG: number | null = null;
  let estimatedBiomassKg: number | null = null;

  await db.withTransactionAsync(async () => {
    const prev = await db.getFirstAsync<{ avg_weight_g: number }>(
      'SELECT avg_weight_g FROM growth_samples WHERE cycle_id = ? ORDER BY sample_date DESC, created_at DESC LIMIT 1',
      parsed.cycleId
    );
    prevAvgWeightG = prev?.avg_weight_g ?? null;

    const stRow = await db.getFirstAsync<{ s: number }>(
      'SELECT COALESCE(SUM(fingerling_count), 0) as s FROM stocking_events WHERE cycle_id = ?',
      parsed.cycleId
    );
    const mlRow = await db.getFirstAsync<{ m: number }>(
      'SELECT COALESCE(SUM(mortality_count), 0) as m FROM mortality_logs WHERE cycle_id = ?',
      parsed.cycleId
    );
    const hvRow = await db.getFirstAsync<{ h: number }>(
      'SELECT COALESCE(SUM(fish_count), 0) as h FROM harvests WHERE cycle_id = ?',
      parsed.cycleId
    );

    const surviving = calcEstimatedSurvivingCount({
      stocked: stRow?.s ?? 0,
      mortality: mlRow?.m ?? 0,
      liveHarvest: hvRow?.h ?? 0,
    });
    estimatedBiomassKg =
      surviving > 0 ? calcEstimatedStandingBiomassKg(surviving, avgWeightG) : null;

    await db.runAsync(
      `INSERT INTO growth_samples (
         id, farm_id, pond_id, cycle_id, sample_date, sample_count,
         total_sample_weight_kg, avg_weight_g, prev_avg_weight_g,
         measurement_method_bn, estimated_biomass_kg, notes_bn,
         recorded_by_bn, sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      id,
      parsed.farmId,
      parsed.pondId,
      parsed.cycleId,
      parsed.sampleDate,
      parsed.sampleCount,
      parsed.totalSampleWeightKg,
      avgWeightG,
      prevAvgWeightG,
      parsed.measurementMethodBn,
      estimatedBiomassKg,
      parsed.notesBn,
      parsed.recordedByBn,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'GROWTH_SAMPLE',
      entityId: id,
      operation: 'CREATE',
      payload: {
        ...parsed,
        id,
        avgWeightG,
        prevAvgWeightG,
        estimatedBiomassKg,
        createdAt: now,
      },
    });
  });

  return {
    id,
    farmId: parsed.farmId,
    pondId: parsed.pondId,
    cycleId: parsed.cycleId,
    sampleDate: parsed.sampleDate,
    sampleCount: parsed.sampleCount,
    totalSampleWeightKg: parsed.totalSampleWeightKg,
    avgWeightG,
    prevAvgWeightG,
    measurementMethodBn: parsed.measurementMethodBn,
    estimatedBiomassKg,
    notesBn: parsed.notesBn,
    recordedByBn: parsed.recordedByBn,
    syncStatus: 'PENDING',
    createdAt: now,
  };
}

export async function listGrowthSamplesByCycle(
  db: SqlExecutor,
  cycleId: string
): Promise<GrowthSample[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    pond_id: string;
    cycle_id: string;
    sample_date: string;
    sample_count: number;
    total_sample_weight_kg: number;
    avg_weight_g: number;
    prev_avg_weight_g: number | null;
    measurement_method_bn: string;
    estimated_biomass_kg: number | null;
    notes_bn: string;
    recorded_by_bn: string;
    sync_status: GrowthSample['syncStatus'];
    created_at: string;
  }>(
    'SELECT * FROM growth_samples WHERE cycle_id = ? ORDER BY sample_date DESC, created_at DESC',
    cycleId
  );

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    pondId: r.pond_id,
    cycleId: r.cycle_id,
    sampleDate: r.sample_date,
    sampleCount: r.sample_count,
    totalSampleWeightKg: r.total_sample_weight_kg,
    avgWeightG: r.avg_weight_g,
    prevAvgWeightG: r.prev_avg_weight_g,
    measurementMethodBn: r.measurement_method_bn,
    estimatedBiomassKg: r.estimated_biomass_kg,
    notesBn: r.notes_bn,
    recordedByBn: r.recorded_by_bn,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));
}
