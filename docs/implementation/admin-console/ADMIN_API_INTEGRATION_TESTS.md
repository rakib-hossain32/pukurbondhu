# PukurBondhu Admin Console — Phase 12D API and Integration Tests

> **AB-04 remediation update (2026-12-19):** The six live role-exposure failures and support self-grant findings recorded in this Phase 12D snapshot are fixed in AB-04: dashboard endpoints use separate `platform.*` permissions, financial/health/audit fields are omitted for unauthorized roles, and the BFF skips unauthorized requests. RBAC now passes 172/172, API security 25/25, operations 26/26, and integration 9/9. This historical report's UI-to-database gap remains open for operation modules: several console pages are still placeholders or static demo views, so the whole Admin Console is **not production-ready**. See `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md`.

**Test date:** 2026-12-18  
**Overall integration result:** **PARTIAL / FAIL — Overview and auth are integrated; six role-exposure checks fail and most Admin Console modules are not wired end-to-end**

## 1. Integration Chain Verified

```text
Efferd Dashboard UI
  -> Admin Frontend (Next.js App Router, :3120)
  -> Next BFF (/api/admin/auth/*, /api/admin/dashboard)
  -> Admin API (Express, /api/v1/admin/*, :4000)
  -> Backend services/repositories
  -> Prisma Client
  -> PostgreSQL (live Neon for read-only verification; PGlite for isolated mutating tests)
```

## 2. In-Memory API -> Service -> PostgreSQL Integration Results

Run with `node --import tsx tests/manual/phase12d-integration-audit.ts` against a fresh PGlite database seeded with the real migrations, RBAC data, five admin roles, two farmers, two farms, and two ponds.

**Result: 9/9 PASS.**

| ID | Check | Result | Evidence |
|---|---|---|---|
| `INT-01` | Dashboard overview metrics equal PostgreSQL aggregate counts | PASS | HTTP 200; `registeredUsers=2`, `activeFarms=2`, `registeredPonds=2`, `trialSubscriptions=2`, `dailyActiveUsers=2`, `monthlyActiveUsers=2`, `failedSyncCount=0`; all 10 KPI counts matched |
| `INT-02` | Subscription analytics initial totals/plan/status/MRR equal DB | PASS | `total=2`, `activeMrrBdt=0`, `byPlan={"TRIAL":2}`, `byStatus={"TRIALING":2}` |
| `INT-03` | Finance subscription update propagates to dashboard MRR | PASS | PATCH 200; analytics updated to `activeMrrBdt=299`, `PRO=1/TRIAL=1`, `ACTIVE=1/TRIALING=1` |
| `INT-04` | Subscriptions list matches persisted rows | PASS | 2 rows; Farm A `PRO/ACTIVE/299` updated by FINANCE_ADMIN; Farm B `TRIAL/TRIALING/0` |
| `INT-05` | Users list total/IDs/status/owned-farm counts match DB with masking | PASS | total=2; exact ID set; owned farm counts match; no raw phone leak |
| `INT-06` | Farms registry totals/counts/subscription summary match DB | PASS | total=2; pond/member/cycle counts and subscription plan/status match; Farm A `PRO/ACTIVE` |
| `INT-07` | Support ticket create/list/detail chain matches DB and masks phone | PASS | Create 201; list total=1 equals DB; detail fields/messages match; masked phone `+88017******41`; no raw phone |
| `INT-08` | Audit log API and recent dashboard activities match DB | PASS | Audit total=13 equals DB; latest activity equals latest DB row (`SUPPORT_TICKET_CREATED`) |
| `INT-09` | Monitoring overview storage/sync/backup metrics match DB | PASS | window=24, DB HEALTHY, attachments `0/0B`, sync `APPLIED/FAILED/CONFLICT = 0/0/0`, failed list=0, backup `NOT_CONFIGURED` consistent |

## 3. Live Read-Only Dashboard -> Frontend -> BFF -> API -> Neon Verification

Run with the existing live verification script against the running Admin production server (`http://127.0.0.1:3120`) and backend (`http://127.0.0.1:4000`).

**Result: `verify-dashboard-live.ts` — ALL PASS (20 checks).**

| KPI / verification | BFF dashboard value | Direct Neon/DB value | Result |
|---|---:|---:|---|
| Registered users | 6 | 6 | PASS |
| Active users (24h) | 3 | 3 | PASS |
| Active farms | 6 | 6 | PASS |
| Total ponds | 12 | 12 | PASS |
| Active subscriptions | 3 | 3 | PASS |
| New registrations (30d) | 6 | 6 | PASS |
| Monthly active users | 3 | 3 | PASS |
| Monthly recurring revenue (BDT) | 747 | 747 | PASS |
| Active culture cycles | 0 | 0 | PASS |
| Trial subscriptions | 3 | 3 | PASS |
| Subscription by plan | `{"FREE":3,"PRO":2,"STANDARD":1}` | same | PASS |
| Subscription by status | `{"TRIALING":3,"ACTIVE":3}` | same | PASS |
| Farm by district | 6 districts × 1 each | same | PASS |
| Recent farms total | 6 | 6 | PASS |
| Sync failed/conflict | 0 / 0 | 0 / 0 | PASS |
| Recent activities newest ID | matched | matched | PASS |
| System health live fields | DB `HEALTHY`, live API sample/error/latency | matched | PASS |
| Date range filter (7/30/90) | `rangeDays=7/30/90` | — | PASS |
| New registrations in 7d window | 6 | 6 | PASS |
| 7d userAnalytics series inside window | 1 point | — | PASS |

No production data was mutated by this check; it performed normal super-admin login/MFA and read-only dashboard/DB reads.

## 4. Live Role Integration Check (CONTENT_MANAGER)

The live role check performed a normal CONTENT_MANAGER BFF login (creating a session/audit row) and read-only dashboard/API calls.

**Result: 14 checks -> 8 passed, 6 failed.**

Passing checks:

- BFF login as CONTENT_MANAGER succeeded without MFA (`role=CONTENT_MANAGER`).
- BFF dashboard loaded (HTTP 200) with permissions `admin.dashboard.read,admin.content.manage`.
- `recentFarms` was omitted (`recentFarms=0`, `recentFarmsTotal=0`) without `admin.farms.read`.
- Backend direct login succeeded.
- Backend `/dashboard/overview` returned 200.
- Backend `/farms` returned 403 `ADMIN_PERMISSION_DENIED`.
- Backend `/monitoring/overview` returned 403 `ADMIN_PERMISSION_DENIED`.
- Backend `/audit-logs` returned 403 `ADMIN_PERMISSION_DENIED`.

Failed checks (role-exposure defects):

| Check | Actual |
|---|---|
| BFF content view should not expose subscription MRR | `subscription={"totalSubscriptions":6,"activeMrrBdt":747}` present |
| BFF content view should not expose system health | `health` keys `database,api,sync,backups,externalProviders` present |
| BFF content view should not expose audit activities | `activities` length 8 present |
| Backend `/dashboard/subscription-analytics` should deny CONTENT_MANAGER | HTTP 200; `activeMrrBdt=747`, `byPlan={"FREE":3,"PRO":2,"STANDARD":1}` |
| Backend `/dashboard/system-health` should deny CONTENT_MANAGER | HTTP 200; DB `HEALTHY`, backups `NOT_CONFIGURED` |
| Backend `/dashboard/recent-activities` should deny CONTENT_MANAGER | HTTP 200; 5 activities returned |

Root cause: `backend/src/modules/admin/dashboard/dashboard.routes.ts` applies only `admin.dashboard.read` to all six dashboard endpoints, and `admin/src/lib/server/dashboard-service.ts` always fetches all six endpoints and always populates `subscription`, `health`, and `activities`. Only `recentFarms` is permission-gated.

## 5. Headless Admin E2E Result

Run against the existing Admin production build (`http://127.0.0.1:3120`).

**Result: `E2E_RESULT: ALL PASS (40 checks)`**

Coverage:

- Unauthenticated overview shows sign-in state; header badge shows `Signed out`.
- Login advances to MFA verification; valid TOTP lands on authenticated dashboard.
- Header role badge/identity after SSR session load.
- Live KPI values rendered: users 6, active users 3, farms 6, ponds 12, active subscriptions 3, new registrations 6, MAU 3, MRR `BDT 747`, platform health, recent activities.
- Dashboard card presence and scrolling; no fabricated comparison history.
- Date range filter updates URL and windowed data; Export JSON visible; Refresh re-fetches.
- API failure/403/401 states show error/permission/sign-in states without fake stats; Retry recovers.
- Account menu opens; Sign out returns to `/login`.
- CONTENT_MANAGER logs in without MFA, sees dashboard, and sees the restricted farm-registry permission notice.

No E2E coverage exists for admin CRUD pages because those pages are not implemented yet (see next section).

## 6. Frontend and BFF Coverage Limits

Inspection of `admin/src/app/api/admin` and `admin/src/app/(console)` confirmed:

- BFF routes exist only for auth (`login`, `mfa/enroll`, `mfa/verify`, `me`, `logout`) and `/api/admin/dashboard`.
- Console pages:
  - `/` — live Overview via BFF.
  - `/support` — static demo snapshot (`getSupportSnapshot()` from `admin/src/services/support-service.ts`), not backend-wired.
  - `/users`, `/farms`, `/subscriptions`, `/content`, `/notifications`, `/monitoring`, `/configuration`, `/admins`, `/audit-logs`, `/backup`, `/settings` — `ModulePlaceholder` placeholders.
- No BFF routes exist for admin operations (user suspension, subscription changes, content publishing, support ticket management, configuration flags, staff management, audit search, backup status/trigger).

Therefore, the **complete** chain `Efferd Dashboard -> Admin Frontend -> Admin API -> Backend Services -> PostgreSQL` is verified only for:

1. Authentication/MFA/logout, and
2. Overview dashboard metrics/cards.

Admin operation UI-to-database integration is **not verifiable** in Phase 12D and is an unresolved functional/integration blocker.

## 7. External Provider State

The following providers are honestly reported as `NOT_CONFIGURED` by monitoring/backup/content APIs in the current environment and were not integration-tested against live providers:

- Cloud backup bucket (`CLOUD_BACKUP_BUCKET`) — `/backup/status` reports `NOT_CONFIGURED`; trigger records `NOT_CONFIGURED` with `sizeBytes=null` (`OPS-16`).
- FCM push delivery (`FCM_SERVICE_ACCOUNT_JSON`) — campaign in-app notifications created, `pushStatus=NOT_CONFIGURED`.
- Object storage — `storageUsage.objectStorageProvider=NOT_CONFIGURED`.
- Sentry crash-free sessions and Google Play Android Vitals — `NOT_CONFIGURED`.
- SMS OTP gateway and Google Play Billing — not configured; not part of this phase's live integration.

## 8. Commands Run

```powershell
# Backend baseline (from backend/)
npm run typecheck; npm run lint; npm run prisma:validate; npm run build; npm test

# In-memory API/DB integration
node --import tsx tests/manual/phase12d-integration-audit.ts

# Live read-only checks (services on 4000/3120)
node --import tsx tests/manual/verify-dashboard-live.ts
node "$env:TEMP\pb_cdp_e2e_12c_v2.mjs"
node "$env:TEMP\pb_bff_role_check.mjs"
```

## 9. Verdict

**PARTIAL / FAIL.** Overview data accuracy is strong (PGlite 9/9, live Neon 20/20, E2E 40/40), but the BFF/dashboard role exposure fails six live checks, and the remaining Admin Console modules are placeholders or static demo snapshots. The Admin Console cannot be accepted as fully integrated or production-ready.
