import type { CultureCycle, Pond, UserRole, WaterQualityLog } from '@/types/domain';
import { getRolePermissionProfile } from '@/features/permissions/role-permissions';

export type RestrictedDomainResource =
  | 'finance'
  | 'farm_create'
  | 'pond_archive'
  | 'team_manage'
  | 'team_view'
  | 'ops_edit';

export class RolePermissionError extends Error {
  readonly role: UserRole;
  readonly resource: RestrictedDomainResource;

  constructor(role: UserRole, resource: RestrictedDomainResource, message?: string) {
    super(
      message ??
        `Permission denied: role '${role}' cannot access '${resource}'`
    );
    this.name = 'RolePermissionError';
    this.role = role;
    this.resource = resource;
  }
}

export function canRoleAccessDomain(
  role: UserRole,
  resource: RestrictedDomainResource
): boolean {
  const profile = getRolePermissionProfile(role);
  switch (resource) {
    case 'finance':
      return profile.canSeeFinance;
    case 'farm_create':
      return profile.canCreateFarm;
    case 'pond_archive':
      return profile.canApprove;
    case 'team_manage':
      return profile.canManageTeam;
    case 'team_view':
      return role === 'owner' || role === 'manager';
    case 'ops_edit':
      return profile.canEditOps;
  }
}

export function assertRoleCanAccessDomain(
  role: UserRole,
  resource: RestrictedDomainResource
): void {
  if (!canRoleAccessDomain(role, resource)) {
    throw new RolePermissionError(role, resource);
  }
}

export interface PondWithRuntimeContext {
  pond: Pond;
  activeCycle: CultureCycle | null;
  latestWater: WaterQualityLog | null;
}

export type PondFilterKey = 'all' | 'active' | 'alert' | 'idle';

export function getFarmScopedPondEntries(params: {
  entries: readonly PondWithRuntimeContext[];
  farmId: string;
  role: UserRole;
  assignedPondIds?: readonly string[] | null;
}): PondWithRuntimeContext[] {
  const profile = getRolePermissionProfile(params.role);
  const allowedIds =
    params.assignedPondIds !== undefined
      ? params.assignedPondIds
      : profile.assignedPondIds;

  return params.entries.filter((item) => {
    if (item.pond.farmId !== params.farmId || item.pond.status === 'ARCHIVED') {
      return false;
    }
    if (allowedIds && !allowedIds.includes(item.pond.id)) {
      return false;
    }
    return true;
  });
}

function isPondAlert(water: WaterQualityLog | null): boolean {
  if (!water) return false;
  return (
    water.flagStatus === 'warning' ||
    water.flagStatus === 'critical' ||
    (water.dissolvedOxygenMgL !== null && water.dissolvedOxygenMgL < 4.5)
  );
}

export function getPondFilterCounts(
  scopedEntries: readonly PondWithRuntimeContext[]
): Record<PondFilterKey, number> {
  return {
    all: scopedEntries.length,
    active: scopedEntries.filter((e) => Boolean(e.activeCycle)).length,
    alert: scopedEntries.filter((e) => isPondAlert(e.latestWater)).length,
    idle: scopedEntries.filter((e) => !e.activeCycle).length,
  };
}

export function getVisiblePondEntries(params: {
  scopedEntries: readonly PondWithRuntimeContext[];
  filter?: PondFilterKey;
  searchQuery?: string;
}): PondWithRuntimeContext[] {
  const filter = params.filter ?? 'all';
  const q = (params.searchQuery ?? '').trim().toLowerCase();

  return params.scopedEntries.filter((entry) => {
    if (filter === 'active' && !entry.activeCycle) return false;
    if (filter === 'alert' && !isPondAlert(entry.latestWater)) return false;
    if (filter === 'idle' && Boolean(entry.activeCycle)) return false;

    if (q) {
      const hay = [
        entry.pond.nameBn,
        entry.pond.nameEn,
        entry.pond.locationBn,
        entry.activeCycle?.nameBn ?? '',
        entry.activeCycle?.speciesBn ?? '',
        entry.activeCycle?.speciesEn ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
