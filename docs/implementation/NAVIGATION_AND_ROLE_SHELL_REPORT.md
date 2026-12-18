# PUKURBONDHU — NATIVE ROLE-BASED APPLICATION SHELL REPORT

**Phase:** Native Expo Router Navigation Shell, Role Dashboards, Context Persistence & Route Access Controls (`mobile/`)  
**Sources of Truth:** `docs/implementation/ROUTE_MAP.md`, `prototype/js/dashboard-roles.js`, `prototype/js/components.js`, `docs/product-audit/ROLE_PERMISSION_MATRIX.md`.  
**Scope Constraint:** Full feature screen CRUD forms (`S05`–`S29`) are deferred to the next implementation phase; this phase delivers the complete role-aware navigation shell, auth stack, context locking/cascading, RBAC route & data guards, four distinct Home dashboards, and restart persistence.

---

## 1. Architecture & Files Implemented

### A. Role Definitions, Access Policies & Session Persistence
- `mobile/src/features/permissions/role-permissions.ts` (`ROLE_PERMISSIONS`, `getQuickRecordActions`, typed `UserRole`: `'owner' | 'manager' | 'worker' | 'accountant'`).
- `mobile/src/features/permissions/route-guards.ts` (`ROUTE_ACCESS_POLICIES`, `evaluateRouteAccess` validating both role permission and `worker` assigned-pond scoping on `/ponds/[pondId]`).
- `mobile/src/database/migrations.ts` (bumped cleanly to `CURRENT_SCHEMA_VERSION = 4` adding `app_session` table for durable active role, onboarding completion, auth mode, locale, and selected Farm · Pond · Cycle persistence across restarts).
- `mobile/src/features/auth/session-persistence.ts` (`loadPersistedSession`, `savePersistedSession`, `resolveCascadingContext` preventing orphan `Pond`/`Cycle` IDs when switching Farms or Roles).
- `mobile/src/services/session-store.ts` & `mobile/src/hooks/use-app-context.ts` (synchronizes Zustand reactive UI state with atomic SQLite `app_session` persistence and query invalidation).

### B. Root Navigation, Auth Stack & Protected Layout Guards
- `mobile/src/app/_layout.tsx` (`SessionBootstrap` resets stale `IN_FLIGHT` outbox rows, hydrates `app_session` from SQLite, computes initial sync snapshot, configures `<Stack>` routes cleanly).
- `mobile/src/app/index.tsx` (`EntryIndex` waits for SQLite hydration before redirecting signed-in/onboarded sessions straight to `/(tabs)` or unstarted sessions to `/(auth)/splash`).
- `mobile/src/app/(auth)/splash.tsx`, `onboarding.tsx`, `sign-in.tsx`: Full Bangla/English onboarding, multi-role selector (`মালিক`, `ম্যানেজার`, `কর্মী`, `হিসাবরক্ষক`), OTP verification flow, and non-blocking `"লোকাল মোডে চালু করুন"` calling `router.replace('/(tabs)')`.
- Route & Data Protection:
  - `mobile/src/components/feedback/PermissionGate.tsx` (evaluates `evaluateRouteAccess` and renders approved Bengali restricted lock screen + `"হোম পেজে ফিরে যান"` redirect when unauthorized).
  - `mobile/src/app/finance/_layout.tsx` & `mobile/src/app/cycles/_layout.tsx` (layout-level route protection).
  - `mobile/src/app/farms/_layout.tsx` & `mobile/src/app/farms/context-switcher.tsx` (`presentation: 'modal'` Farm · Pond · Cycle switcher respecting Worker restrictions).
  - Protected wrappers & `<ContextLockBar />` integrated on `farms/form.tsx`, `ponds/form.tsx`, `ponds/[pondId].tsx`, `operations/{feeding,water-quality,mortality,growth}.tsx`, and `team/{members,tasks}.tsx`.

### C. Four Distinct Flagship Home Dashboards & Role-Aware Navigation Bar
- `mobile/src/features/home/AquaticCanopyHeader.tsx` (dark forest canopy with bottom ivory arch for Owner/Manager; light pale/ivory canopy for Worker/Accountant; preserved `.webp` 3D hero artwork; clickable Farm Switcher pill for permitted roles; `StatusIndicator mode="sync"`).
- `mobile/src/features/home/OwnerHomeDashboard.tsx` (Estate snapshot canopy, Editorial Operating Profit Hero + Cash vs Receivable split track + 3-col hairline Revenue/Expenses/Receivables, Pond Habitat Rail, Feed Reserve Runway, Low Feed Alert, Executive Shortcuts).
- `mobile/src/features/home/ManagerHomeDashboard.tsx` (Task progress header canopy, Field Triage Alerts first, 2×2 tactical operations grid, interactive task completion list; zero owner financial figures).
- `mobile/src/features/home/WorkerHomeDashboard.tsx` (Personal greeting without Farm Switcher, Sculpted Deep Teal Focus Ripple Banner with feed/complete CTAs, strictly SQL-scoped assigned ponds `pond-1` & `pond-3`, large field issue & water observation buttons, supervisor instruction; zero financial charts/metrics).
- `mobile/src/features/home/AccountantHomeDashboard.tsx` (Treasury canopy with cash received headline, Sales Collection reconciliation track + Receivables/Payables/Net trio, 2×2 ledger grid, open receivable alert, recent expense ledger).
- Role-Aware Navigation & Tabs:
  - `mobile/src/components/navigation/BottomTabBar.tsx`: Preserves negative-space curved SVG cutout and sculpted center squircle while dynamically mapping all 5 labels & icons per active role (`Owner`, `Manager`, `Worker`, `Accountant`).
  - `mobile/src/components/navigation/QuickRecordSheet.tsx` & `mobile/src/app/(tabs)/_layout.tsx`: Connects Quick Record bottom sheet (exact 4 role-filtered actions) and adds Android `BackHandler` behavior closing the sheet if open or returning from secondary tabs (`ponds`, `reports`, `profile`) to Home (`/(tabs)`).
  - `mobile/src/app/(tabs)/index.tsx`, `ponds.tsx`, `reports.tsx`, `profile.tsx`: Distinct role-appropriate experiences (`Worker` pond tab scoped; `Accountant` second tab routes to Finance Ledger; `Manager`/`Worker` fourth tab opens Tasks instead of Owner Reports; `Profile` tab includes persisted Role & Language switchers and Sign Out).

---

## 2. Verification Results

1. **TypeScript Static Check (`.\node_modules\.bin\tsc.cmd --noEmit` in `mobile/`):** Exited `0` (0 errors).
2. **Automated Domain, SQLite, RBAC & Restart Suite (`node tests/run-tests.mjs` in `mobile/`):** Exited `0` — `ALL 9 DOMAIN, SQLITE, OFFLINE SYNC & ROLE SHELL TEST SUITES PASSED.` Suite 9 explicitly verified:
   - Role access matrix across `farms/form`, `finance/expenses`, `operations/feeding`, and dynamic `/ponds/[pondId]` Worker pond scope (`pond-1` allowed, `pond-2` denied).
   - Quick Record 4-action sets for all 4 roles.
   - `resolveCascadingContext` preventing stale pond selection when switching to Worker role (`pond-2` auto-corrected to assigned `pond-1` & `cycle-1`).
   - `savePersistedSession` + `loadPersistedSession` preserving `activeRole`, `isAuthenticated`, `hasCompletedOnboarding`, `locale`, and `selectedFarmId` across simulated SQLite app restart.
3. **Expo Android Hermes & Web Bundle Export:**
   - `npx expo export --platform android --output-dir .expo-verify-shell-android` -> Exited `0` (`2184` modules, `_expo/static/js/android/entry-c436c5251ac2ed448c0f774e4afa8d22.hbc`, `5.7 MB`).
   - `npx expo export --platform web --output-dir .expo-verify-shell-web` -> Exited `0` (`35` web bundle chunks across `33` static routes). Temporary build outputs removed cleanly afterward.
4. **Headless Chrome Navigation, Guard & Restart Verification (`scratch/verify_shell.mjs`):**
   - Verified Auth sequence (`Splash` -> `Onboarding` -> `Sign-In` -> Local Mode -> `/(tabs)`).
   - Captured & visually verified all 4 distinct Home Dashboards (`owner`, `manager`, `worker`, `accountant`) plus compact `360×800` layout (`overflow360: {"w":360,"sw":360}`, zero horizontal clipping) and role-specific Bottom Navigation labels.
   - Confirmed direct deep-link navigation as `worker` to `/finance/expenses` (`"আর্থিক তথ্য সংরক্ষিত"`) and `/ponds/pond-2` (`"এই পুকুরটি আপনার তালিকায় নেই"`) rendered `PermissionGate` block screens cleanly without leaking protected data.
   - Verified Chrome root (`/`) reload restored persisted `manager` session directly into Manager Home Dashboard (`"অপারেশনস কমান্ড · করিম উদ্দিন"`). *(Note: during fast multi-page browser reload mid-OPFS write, Chrome's single-handle Web OPFS SQLite lock requires settling before full `Page.navigate`; adding `about:blank` flush resolved the Web test harness race cleanly. Native Android `expo-sqlite` WAL does not share this Web-only OPFS restriction, though on-device Android APK testing awaits an Android SDK/emulator host.)*
5. **Approved Prototype Regression Check (`node tests/verify-pukurbondhu.mjs`):** Exited `0` — `ALL 15 AUTOMATED TEST SUITES PASSED (31 screens × 4 personas = 124 renders verified)`.
