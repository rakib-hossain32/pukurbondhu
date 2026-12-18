import { useCallback } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { useQueryClient } from '@tanstack/react-query';
import { useSessionStore } from '@/services/session-store';
import { getRolePermissionProfile } from '@/features/permissions/role-permissions';
import {
  resolveCascadingContext,
  savePersistedSession,
} from '@/features/auth/session-persistence';
import type { AppLocale, AreaUnit, FeedWeightPref, SyncState, UserRole } from '@/types/domain';

export function useAppContext() {
  const db = useSQLiteContext();
  const queryClient = useQueryClient();

  const role = useSessionStore((s) => s.role);
  const locale = useSessionStore((s) => s.locale);
  const syncState = useSessionStore((s) => s.syncState);
  const areaUnitPref = useSessionStore((s) => s.areaUnitPref);
  const bighaDecimal = useSessionStore((s) => s.bighaDecimal);
  const weightUnitPref = useSessionStore((s) => s.weightUnitPref);
  const remindersEnabled = useSessionStore((s) => s.remindersEnabled);
  const selectedFarmId = useSessionStore((s) => s.selectedFarmId);
  const selectedPondId = useSessionStore((s) => s.selectedPondId);
  const selectedCycleId = useSessionStore((s) => s.selectedCycleId);
  const isAuthenticated = useSessionStore((s) => s.isAuthenticated);
  const isLocalMode = useSessionStore((s) => s.isLocalMode);

  const setRoleStore = useSessionStore((s) => s.setRole);
  const setLocaleStore = useSessionStore((s) => s.setLocale);
  const setSyncStateStore = useSessionStore((s) => s.setSyncState);
  const setUnitPrefsStore = useSessionStore((s) => s.setUnitPreferences);
  const setContextStore = useSessionStore((s) => s.setContext);
  const setAuthModeStore = useSessionStore((s) => s.setAuthMode);
  const signOutStore = useSessionStore((s) => s.signOutSession);

  const profile = getRolePermissionProfile(role);

  const switchRole = useCallback(
    async (nextRole: UserRole) => {
      const ctx = await resolveCascadingContext(db, {
        farmId: selectedFarmId,
        preferredPondId: selectedPondId,
        preferredCycleId: selectedCycleId,
        role: nextRole,
      });
      setRoleStore(nextRole);
      setContextStore(ctx);
      await savePersistedSession(db, {
        activeRole: nextRole,
        selectedFarmId: ctx.farmId,
        selectedPondId: ctx.pondId,
        selectedCycleId: ctx.cycleId,
      });
      await queryClient.invalidateQueries({ queryKey: ['ponds'] });
      await queryClient.invalidateQueries({ queryKey: ['cycles'] });
    },
    [db, selectedFarmId, selectedPondId, selectedCycleId, setRoleStore, setContextStore, queryClient]
  );

  const selectFarm = useCallback(
    async (farmId: string) => {
      const ctx = await resolveCascadingContext(db, {
        farmId,
        role,
      });
      setContextStore(ctx);
      await savePersistedSession(db, {
        selectedFarmId: ctx.farmId,
        selectedPondId: ctx.pondId,
        selectedCycleId: ctx.cycleId,
      });
      await queryClient.invalidateQueries({ queryKey: ['ponds'] });
      await queryClient.invalidateQueries({ queryKey: ['cycles'] });
      return ctx;
    },
    [db, role, setContextStore, queryClient]
  );

  const selectPond = useCallback(
    async (pondId: string) => {
      const ctx = await resolveCascadingContext(db, {
        farmId: selectedFarmId,
        preferredPondId: pondId,
        role,
      });
      setContextStore(ctx);
      await savePersistedSession(db, {
        selectedFarmId: ctx.farmId,
        selectedPondId: ctx.pondId,
        selectedCycleId: ctx.cycleId,
      });
      await queryClient.invalidateQueries({ queryKey: ['cycles'] });
      return ctx;
    },
    [db, selectedFarmId, role, setContextStore, queryClient]
  );

  const selectCycle = useCallback(
    async (cycleId: string) => {
      const ctx = {
        farmId: selectedFarmId,
        pondId: selectedPondId,
        cycleId,
      };
      setContextStore(ctx);
      await savePersistedSession(db, { selectedCycleId: cycleId });
      return ctx;
    },
    [db, selectedFarmId, selectedPondId, setContextStore]
  );

  const switchLocale = useCallback(
    async (nextLocale: AppLocale) => {
      setLocaleStore(nextLocale);
      await savePersistedSession(db, { locale: nextLocale });
    },
    [db, setLocaleStore]
  );

  const setSyncState = useCallback(
    (nextSync: SyncState) => {
      setSyncStateStore(nextSync);
    },
    [setSyncStateStore]
  );

  const updatePreferences = useCallback(
    async (prefs: {
      locale?: AppLocale;
      areaUnitPref?: AreaUnit;
      bighaDecimal?: number;
      weightUnitPref?: FeedWeightPref;
      remindersEnabled?: boolean;
    }) => {
      if (prefs.locale) {
        setLocaleStore(prefs.locale);
      }
      setUnitPrefsStore(prefs);
      await savePersistedSession(db, {
        ...(prefs.locale ? { locale: prefs.locale } : {}),
        ...(prefs.areaUnitPref ? { areaUnitPref: prefs.areaUnitPref } : {}),
        ...(prefs.bighaDecimal ? { bighaDecimal: prefs.bighaDecimal } : {}),
        ...(prefs.weightUnitPref ? { weightUnitPref: prefs.weightUnitPref } : {}),
        ...(prefs.remindersEnabled !== undefined
          ? { remindersEnabled: prefs.remindersEnabled }
          : {}),
      });
    },
    [db, setLocaleStore, setUnitPrefsStore]
  );

  const completeSignIn = useCallback(
    async (params: { isLocalMode: boolean; role: UserRole }) => {
      const ctx = await resolveCascadingContext(db, {
        farmId: selectedFarmId,
        preferredPondId: selectedPondId,
        preferredCycleId: selectedCycleId,
        role: params.role,
      });
      setAuthModeStore({
        isAuthenticated: true,
        isLocalMode: params.isLocalMode,
        role: params.role,
      });
      setContextStore(ctx);
      await savePersistedSession(db, {
        isAuthenticated: true,
        isLocalMode: params.isLocalMode,
        hasCompletedOnboarding: true,
        activeRole: params.role,
        selectedFarmId: ctx.farmId,
        selectedPondId: ctx.pondId,
        selectedCycleId: ctx.cycleId,
      });
    },
    [db, selectedFarmId, selectedPondId, selectedCycleId, setAuthModeStore, setContextStore]
  );

  const signOut = useCallback(async () => {
    signOutStore();
    await savePersistedSession(db, {
      isAuthenticated: false,
      hasCompletedOnboarding: false,
    });
  }, [db, signOutStore]);

  return {
    role,
    locale,
    syncState,
    areaUnitPref,
    bighaDecimal,
    weightUnitPref,
    remindersEnabled,
    profile,
    selectedFarmId,
    selectedPondId,
    selectedCycleId,
    isAuthenticated,
    isLocalMode,
    switchRole,
    selectFarm,
    selectPond,
    selectCycle,
    switchLocale,
    setSyncState,
    updatePreferences,
    completeSignIn,
    signOut,
  };
}
