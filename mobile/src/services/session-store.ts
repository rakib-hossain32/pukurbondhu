import { create } from 'zustand';
import { Env } from '@/config/env';
import type { AppLocale, AreaUnit, FeedWeightPref, SyncState, UserRole } from '@/types/domain';
import type { PersistedSessionRecord } from '@/features/auth/session-persistence';

interface SessionState {
  hydrated: boolean;
  activeUserId: string;
  isAuthenticated: boolean;
  isLocalMode: boolean;
  locale: AppLocale;
  role: UserRole;
  syncState: SyncState;
  selectedFarmId: string;
  selectedPondId: string;
  selectedCycleId: string;
  areaUnitPref: AreaUnit;
  bighaDecimal: number;
  weightUnitPref: FeedWeightPref;
  remindersEnabled: boolean;
  hasCompletedOnboarding: boolean;
  hydrateFromSqlite: (record: PersistedSessionRecord) => void;
  setLocale: (locale: AppLocale) => void;
  setRole: (role: UserRole) => void;
  setSyncState: (syncState: SyncState) => void;
  setSelectedFarmId: (farmId: string) => void;
  setSelectedPondId: (pondId: string) => void;
  setSelectedCycleId: (cycleId: string) => void;
  setContext: (ctx: { farmId: string; pondId: string; cycleId: string }) => void;
  setUnitPreferences: (prefs: {
    areaUnitPref?: AreaUnit;
    bighaDecimal?: number;
    weightUnitPref?: FeedWeightPref;
    remindersEnabled?: boolean;
  }) => void;
  setAuthMode: (params: { isAuthenticated: boolean; isLocalMode: boolean; role?: UserRole }) => void;
  completeOnboarding: () => void;
  signOutSession: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  hydrated: false,
  activeUserId: 'user-local',
  isAuthenticated: false,
  isLocalMode: true,
  locale: Env.defaultLocale,
  role: 'owner',
  syncState: 'local',
  selectedFarmId: 'farm-1',
  selectedPondId: 'pond-1',
  selectedCycleId: 'cycle-1',
  areaUnitPref: 'decimal',
  bighaDecimal: 33,
  weightUnitPref: 'kg',
  remindersEnabled: true,
  hasCompletedOnboarding: false,
  hydrateFromSqlite: (record) =>
    set({
      hydrated: true,
      activeUserId: record.activeUserId,
      role: record.activeRole,
      isAuthenticated: record.isAuthenticated,
      isLocalMode: record.isLocalMode,
      hasCompletedOnboarding: record.hasCompletedOnboarding,
      locale: record.locale,
      selectedFarmId: record.selectedFarmId,
      selectedPondId: record.selectedPondId,
      selectedCycleId: record.selectedCycleId,
      areaUnitPref: record.areaUnitPref,
      bighaDecimal: record.bighaDecimal,
      weightUnitPref: record.weightUnitPref,
      remindersEnabled: record.remindersEnabled,
    }),
  setLocale: (locale) => set({ locale }),
  setRole: (role) => set({ role }),
  setSyncState: (syncState) => set({ syncState }),
  setSelectedFarmId: (selectedFarmId) => set({ selectedFarmId }),
  setSelectedPondId: (selectedPondId) => set({ selectedPondId }),
  setSelectedCycleId: (selectedCycleId) => set({ selectedCycleId }),
  setContext: (ctx) =>
    set({
      selectedFarmId: ctx.farmId,
      selectedPondId: ctx.pondId,
      selectedCycleId: ctx.cycleId,
    }),
  setUnitPreferences: (prefs) =>
    set((prev) => ({
      areaUnitPref: prefs.areaUnitPref ?? prev.areaUnitPref,
      bighaDecimal: prefs.bighaDecimal ?? prev.bighaDecimal,
      weightUnitPref: prefs.weightUnitPref ?? prev.weightUnitPref,
      remindersEnabled: prefs.remindersEnabled ?? prev.remindersEnabled,
    })),
  setAuthMode: ({ isAuthenticated, isLocalMode, role }) =>
    set((prev) => ({
      isAuthenticated,
      isLocalMode,
      hasCompletedOnboarding: true,
      role: role ?? prev.role,
    })),
  completeOnboarding: () => set({ hasCompletedOnboarding: true }),
  signOutSession: () =>
    set({
      isAuthenticated: false,
      hasCompletedOnboarding: false,
    }),
}));
