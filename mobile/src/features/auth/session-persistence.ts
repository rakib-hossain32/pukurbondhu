import type { SqlExecutor } from '@/database/types';
import { listCyclesByPond, listPondsByFarm } from '@/repositories/pond-repository';
import type { AppLocale, AreaUnit, FeedWeightPref, UserRole } from '@/types/domain';

export interface PersistedSessionRecord {
  activeUserId: string;
  activeRole: UserRole;
  isAuthenticated: boolean;
  isLocalMode: boolean;
  hasCompletedOnboarding: boolean;
  locale: AppLocale;
  selectedFarmId: string;
  selectedPondId: string;
  selectedCycleId: string;
  areaUnitPref: AreaUnit;
  bighaDecimal: number;
  weightUnitPref: FeedWeightPref;
  remindersEnabled: boolean;
}

interface SessionRow {
  active_user_id: string;
  active_role: UserRole;
  is_authenticated: number;
  is_local_mode: number;
  has_completed_onboarding: number;
  locale: AppLocale;
  selected_farm_id: string;
  selected_pond_id: string;
  selected_cycle_id: string;
  area_unit_pref: AreaUnit;
  bigha_decimal: number;
  weight_unit_pref?: FeedWeightPref;
  reminders_enabled?: number;
}

export async function loadPersistedSession(
  db: SqlExecutor
): Promise<PersistedSessionRecord | null> {
  const row = await db.getFirstAsync<SessionRow>(
    'SELECT * FROM app_session WHERE id = 1'
  );
  if (!row) return null;
  return {
    activeUserId: row.active_user_id,
    activeRole: row.active_role,
    isAuthenticated: Boolean(row.is_authenticated),
    isLocalMode: Boolean(row.is_local_mode),
    hasCompletedOnboarding: Boolean(row.has_completed_onboarding),
    locale: row.locale,
    selectedFarmId: row.selected_farm_id,
    selectedPondId: row.selected_pond_id,
    selectedCycleId: row.selected_cycle_id,
    areaUnitPref: row.area_unit_pref,
    bighaDecimal: row.bigha_decimal,
    weightUnitPref: row.weight_unit_pref === 'maund' ? 'maund' : 'kg',
    remindersEnabled: row.reminders_enabled === undefined ? true : Boolean(row.reminders_enabled),
  };
}

export async function savePersistedSession(
  db: SqlExecutor,
  patch: Partial<PersistedSessionRecord>
): Promise<PersistedSessionRecord> {
  const current = (await loadPersistedSession(db)) ?? {
    activeUserId: 'user-local',
    activeRole: 'owner' as UserRole,
    isAuthenticated: false,
    isLocalMode: true,
    hasCompletedOnboarding: false,
    locale: 'bn' as AppLocale,
    selectedFarmId: 'farm-1',
    selectedPondId: 'pond-1',
    selectedCycleId: 'cycle-1',
    areaUnitPref: 'decimal' as AreaUnit,
    bighaDecimal: 33,
    weightUnitPref: 'kg' as FeedWeightPref,
    remindersEnabled: true,
  };

  const merged: PersistedSessionRecord = { ...current, ...patch };
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO app_session (
       id, active_user_id, active_role, is_authenticated, is_local_mode,
       has_completed_onboarding, locale, selected_farm_id, selected_pond_id,
       selected_cycle_id, area_unit_pref, bigha_decimal, weight_unit_pref,
       reminders_enabled, updated_at
     ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       active_user_id = excluded.active_user_id,
       active_role = excluded.active_role,
       is_authenticated = excluded.is_authenticated,
       is_local_mode = excluded.is_local_mode,
       has_completed_onboarding = excluded.has_completed_onboarding,
       locale = excluded.locale,
       selected_farm_id = excluded.selected_farm_id,
       selected_pond_id = excluded.selected_pond_id,
       selected_cycle_id = excluded.selected_cycle_id,
       area_unit_pref = excluded.area_unit_pref,
       bigha_decimal = excluded.bigha_decimal,
       weight_unit_pref = excluded.weight_unit_pref,
       reminders_enabled = excluded.reminders_enabled,
       updated_at = excluded.updated_at`,
    merged.activeUserId,
    merged.activeRole,
    merged.isAuthenticated ? 1 : 0,
    merged.isLocalMode ? 1 : 0,
    merged.hasCompletedOnboarding ? 1 : 0,
    merged.locale,
    merged.selectedFarmId,
    merged.selectedPondId,
    merged.selectedCycleId,
    merged.areaUnitPref,
    merged.bighaDecimal,
    merged.weightUnitPref,
    merged.remindersEnabled ? 1 : 0,
    now
  );

  return merged;
}

/**
 * Guarantees selected Farm, Pond, and Culture Cycle remain referentially valid and
 * respects Worker pond isolation whenever switching farms, ponds, or roles.
 */
export async function resolveCascadingContext(
  db: SqlExecutor,
  params: {
    farmId: string;
    preferredPondId?: string;
    preferredCycleId?: string;
    role: UserRole;
  }
): Promise<{
  farmId: string;
  pondId: string;
  cycleId: string;
}> {
  const ponds = await listPondsByFarm(db, params.farmId, params.role);
  const validPond =
    ponds.find((p) => p.id === params.preferredPondId) ?? ponds[0] ?? null;
  const resolvedPondId = validPond?.id ?? '';

  let resolvedCycleId = '';
  if (resolvedPondId) {
    const cycles = await listCyclesByPond(db, resolvedPondId);
    const activeMatch =
      cycles.find((c) => c.id === params.preferredCycleId) ??
      cycles.find((c) => c.status === 'ACTIVE') ??
      cycles[0] ??
      null;
    resolvedCycleId = activeMatch?.id ?? '';
  }

  return {
    farmId: params.farmId,
    pondId: resolvedPondId,
    cycleId: resolvedCycleId,
  };
}
