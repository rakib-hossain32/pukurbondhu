# PukurBondhu Admin Console — Dashboard API Verification

**Phase:** 12C  
> **AB-04/AB-05 update (2026-12-19):** Dashboard authorization now uses granular `platform.*` permissions per endpoint and per metric group, not the legacy `admin.dashboard.read` route-wide guard. The historical 12C pass below remains evidence for data accuracy; current AB-04 enforcement is documented in `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md` and current analytics semantics in `AB-05_ADMIN_ANALYTICS_REPORT.md`.

**Date:** 2026-12-18  
**Environment:** Windows (PowerShell 5.1) · Node.js v26.14.0 · npm 11.21.3 · Next.js 16.5.3 (production `next start`) · Express 5 + Prisma 7 · Neon PostgreSQL (live)  
**Result:** ALL PASS — static checks, automated tests, live API-vs-database cross-checks, RBAC checks, SSR session check and 40-check headless-Chrome E2E.

---

## 1. Runtime Configuration Used for Verification

| Service | Command / setting | Notes |
| :--- | :--- | :--- |
| Backend API | `node --import tsx src/server.ts` in `backend/`, listening on `http://127.0.0.1:4000` | Uses `backend/.env` (`DATABASE_URL` → Neon PostgreSQL). |
| Admin console | `node node_modules\next\dist\bin\next start -p 3120` in `admin/` with `PUKURBONDHU_API_ORIGIN=http://127.0.0.1:4000` and `ADMIN_COOKIE_SECURE=false` | `ADMIN_COOKIE_SECURE=false` exists only so the session cookie is accepted over local plain HTTP; default in production is `Secure`. |
| BFF origin | `http://127.0.0.1:3120` | `curl`/fetch tests call `http://127.0.0.1:3120/api/admin/*`; the BFF calls the backend server-side. |

Build under test: latest `npm run build` after all Phase 12C edits (including sign-out hard navigation and error-state clearing).

---

## 2. Static & Build Verification

| Check | Command | Outcome |
| :--- | :--- | :--- |
| Admin TypeScript | `cd admin && npx tsc --noEmit` | **PASS** — exit 0 |
| Admin ESLint | `cd admin && npm run lint` | **PASS** — exit 0, 0 errors / 0 warnings |
| Admin production build | `cd admin && npm run build` | **PASS** — Next.js 16.5.3, Cache Components enabled, Partial Prefetching enabled, 23/23 pages generated (0 errors) |
| Backend TypeScript | `cd backend && npm run typecheck` | **PASS** — exit 0 (includes `tests/manual/*`) |
| Backend ESLint | `cd backend && npm run lint` | **PASS** — exit 0 |
| Prisma schema | `cd backend && npm run prisma:validate` | **PASS** — "The schema at prisma\schema.prisma is valid" |
| Backend build | `cd backend && npm run build` | **PASS** — exit 0 |
| Backend automated tests | `cd backend && npm test` | **PASS** — Vitest 4.1.12: 15 test files passed, 35 tests passed (includes `05-admin-management-api-contracts`, `06-architecture-boundaries`, `07-dashboard-api-verification`) |
| Mobile regression | `cd mobile && npx tsc --noEmit` and `node tests/run-tests.mjs` | **PASS** — TypeScript exit 0; 13/13 domain/SQLite/offline/farm/operations/financial/team/settings suites passed |
| Mobile / tokens / prototype untouched | `git status --short -- mobile tokens prototype` | **PASS** — empty output |

Admin route table from the final build:

```text
┌ ◐ /
├ ○ /_not-found
├ ◐ /admins
├ ƒ /api/admin/auth/login
├ ƒ /api/admin/auth/logout
├ ƒ /api/admin/auth/me
├ ƒ /api/admin/auth/mfa/enroll
├ ƒ /api/admin/auth/mfa/verify
├ ƒ /api/admin/dashboard
├ ◐ /audit-logs
├ ◐ /backup
├ ◐ /configuration
├ ◐ /content
├ ◐ /farms
├ ○ /login
├ ◐ /monitoring
├ ◐ /notifications
├ ◐ /settings
├ ◐ /subscriptions
├ ◐ /support
└ ◐ /users
```

---

## 3. Live Dashboard vs Direct Database Verification

Script: `backend/tests/manual/verify-dashboard-live.ts`  
What it does: logs in through the Next BFF `/api/admin/auth/login` + `/api/admin/auth/mfa/verify` with TOTP, requests `/api/admin/dashboard?days=7|30|90`, and compares every KPI, chart aggregate, health field, recent farm total and audit entry against direct Prisma queries on the same Neon PostgreSQL database (using the same `resolveDateWindow` logic for the date window).

Command (from `backend/`, env vars supplied locally; secrets not stored in this document):

```powershell
$env:PB_ADMIN_EMAIL = "<verification SUPER_ADMIN email>"
$env:PB_ADMIN_PASSWORD = "<verification password>"
$env:PB_ADMIN_TOTP_SECRET = "<verification TOTP secret>"
node --import tsx tests/manual/verify-dashboard-live.ts
```

Observed output (2026-12-18):

```text
=== KPI CROSS-CHECK (dashboard 30d vs direct DB) ===
PASS | Registered Users | api=6 | db=6
PASS | Active Users (24h) | api=3 | db=3
PASS | Active Farms | api=6 | db=6
PASS | Total Ponds | api=12 | db=12
PASS | Active Subscriptions | api=3 | db=3
PASS | New Registrations (30d) | api=6 | db=6
PASS | Monthly Active Users | api=3 | db=3
PASS | Monthly Recurring Revenue | api=747 | db=747
PASS | Active Culture Cycles | api=0 | db=0
PASS | Trial Subscriptions | api=3 | db=3
PASS | Subscription byPlan | api={"FREE":3,"PRO":2,"STANDARD":1} | db={"PRO":2,"FREE":3,"STANDARD":1}
PASS | Subscription byStatus | api={"TRIALING":3,"ACTIVE":3} | db={"TRIALING":3,"ACTIVE":3}
PASS | Farm byDistrict | api=[{"district":"কুমিল্লা","count":1},{"district":"ঢাকা","count":1},{"district":"বগুড়া","count":1},{"district":"ময়মনসিংহ","count":1},{"district":"যশোর","count":1},{"district":"রাজশাহী","count":1}] | db=[same]
PASS | Recent farms total | api=6 | db=6
PASS | Sync failed/conflict | api=0/0 | db=0/0
PASS | Recent activities newest id | api=7d867617-43f4-42b5-b799-12e97a33b235 | db=7d867617-43f4-42b5-b799-12e97a33b235
PASS | System health live fields | db=HEALTHY apiSamples=319 errorRate=0 avgLatency=493ms
PASS | Date range filter (7/30/90) | rangeDays=7/30/90
PASS | New registrations in 7d window | api=6 | db=6
PASS | 7d userAnalytics series inside window | points=1

RESULT: ALL PASS
```

Validation against requirements:

| Dashboard figure | Verified value | Requirement satisfied |
| :--- | :--- | :--- |
| Registered Users | 6 | Real `User` count excluding `DELETED`. |
| Active Users (24h) | 3 | Real `lastActiveAt` within 24 h, active status. |
| Active Farms | 6 | Real `Farm.status = ACTIVE`. |
| Total Ponds | 12 (0 active cycles) | Real `Pond.status = ACTIVE` + `CultureCycle.status = ACTIVE`. |
| Active Subscriptions | 3 (3 trialing) | Real `Subscription.status` counts. |
| New Registrations | 6 in 7-day and 30-day windows | Real count within Asia/Dhaka window. |
| Monthly Active Users | 3 | Real 30-day active users. |
| MRR | BDT 747 = 299 + 299 + 149 | Backend-computed sum of `monthlyPriceBdt` for `ACTIVE` subscriptions. |
| Subscription mix | FREE 3, PRO 2, STANDARD 1 | Backend `byPlan`; matches DB group-by. |
| Farm by district | 6 districts × 1 | Backend `byDistrict`; matches DB group-by. |
| Recent farms total | 6 (BFF returns newest 5 rows) | Matches DB `Farm.count()`. |
| Sync failures | 0 failed / 0 conflicts | Matches `SyncOperation` counts. |
| System health | DB `HEALTHY`, 319 API samples/hour, 0% error rate, 493 ms avg latency | Live DB ping + `ApiRequestMetricLog` last hour. |
| Recent activities | Newest audit id matches DB | `AdminAuditLog` ordered `createdAt desc`, limit 8. |
| Date range | rangeDays 7/30/90 accepted; 7-day registration count and series inside window | Range filtering verified. |

---

## 4. Role-Restriction Verification

Script: `backend/tests/manual/verify-role-restrictions.ts`  
What it does: upserts the `CONTENT_MANAGER` verification account, logs in through the BFF (no MFA for this role), inspects the dashboard payload and permissions, then calls the backend directly to confirm authorization is enforced server-side.

Command: `node --import tsx tests/manual/verify-role-restrictions.ts` (from `backend/`).

Observed output:

```text
PASS | BFF login CONTENT_MANAGER | http=200 role=CONTENT_MANAGER
PASS | Dashboard loads for CONTENT_MANAGER | http=200
PASS | No admin.farms.read permission | permissions=admin.dashboard.read,admin.content.manage
PASS | Recent farms omitted for restricted role | recentFarms=0 total=0
PASS | Dashboard metrics still populated | registeredUsers=6
PASS | Backend denies /admin/farms for CONTENT_MANAGER | http=403 code=ADMIN_PERMISSION_DENIED
PASS | Backend allows /admin/dashboard/overview | http=200

RESULT: ALL PASS
```

---

## 5. SSR Session Shell Verification

A cookie-authenticated `GET /` was requested directly from the Next.js production server to confirm the streamed server shell renders the admin identity (no "Signed out" hydration flash):

```text
login status 200 requiresMfa true hasChallenge true
verify status 200 ok true role SUPER_ADMIN displayName Phase 12C Verification Admin
cookie? true secure? false httpOnly? true
SSR / status 200 len 69422
SSR has role badge SUPER ADMIN: true
SSR has display name: true
SSR has Signed out: false
title: PukurBondhu Admin Console · পুকুরবন্ধু
```

`secure? false` reflects the explicit local `ADMIN_COOKIE_SECURE=false` override for plain-HTTP verification; `httpOnly? true` is asserted.

---

## 6. Headless-Chrome End-to-End Verification (40 Checks)

Script: `%TEMP%\pb_cdp_e2e_12c_v2.mjs` (temporary harness, outside the repository) driving the production server at `1440×900` via the Chrome DevTools Protocol. Full machine-readable results: [screenshots/phase12c-e2e-summary.json](./screenshots/phase12c-e2e-summary.json).

| Group | Checks | Outcome |
| :--- | :--- | :--- |
| Unauthenticated `/` | Sign-in-required card; `Signed out` header badge | 2/2 PASS |
| Login + MFA + session | Password step → "Two-factor verification"; TOTP verify → dashboard; SSR `SUPER ADMIN` badge; no "Signed out" when authenticated | 4/4 PASS |
| KPI values | Registered Users 6, Active Users (24h) 3, Active Farms 6, Total Ponds 12, Active Subscriptions 3, New Registrations 6, Monthly Active Users 3, MRR BDT 747; no "No comparison period" text | 9/9 PASS |
| Layout & lower cards | Inner `<main>` scrolls (scrollHeight 2130, clientHeight 828, scrollTop 1302 after scroll); Farm growth, API error rate, Platform health, Recent farm registrations, Recent administrative activities, Failed sync jobs, Crash & ANR telemetry, Cloud backup provider, Backup status present; honest error-rate history note | 11/11 PASS |
| Date range | Selecting "Last 7 days" updates URL to `/?days=7` and windowed copy ("last 7 days", "Within 7-day window") | 2/2 PASS |
| Export & refresh | Export JSON visible for authorized role; Refresh re-fetches and keeps dashboard rendered | 2/2 PASS |
| Account menu | Keyboard-opened menu shows `Phase 12C Verification Admin` and `Sign out` | 1/1 PASS |
| Failure & recovery states | 500/network → "Dashboard data unavailable" with no KPI figures; Retry recovers and clears the error card; 403 → "Permission denied" with `Role lacks admin.dashboard.read.`; Refresh recovers and clears; 401 → "Administrator sign-in required"; Retry recovers and clears | 6/6 PASS |
| Sign out | Menu sign out returns to `/login` with the fresh sign-in form (no stale MFA step) | 1/1 PASS |
| Restricted role (browser) | CONTENT_MANAGER logs in without MFA, sees dashboard + `CONTENT MANAGER` badge; farm card shows "Farm registry access is not granted to your role" | 2/2 PASS |

Final line: `E2E_RESULT: ALL PASS (40 checks)`.

Notes on test fidelity:

- Failure states were induced by temporarily replacing `window.fetch` for `/api/admin/dashboard` with synthetic `500` / `403` / `401` JSON responses, then restoring it; the UI's real error-handling, Retry and recovery paths were exercised.
- The 403/401 states were also verified against the real backend authorization path in `verify-role-restrictions.ts` (real `403 ADMIN_PERMISSION_DENIED` from `/admin/farms`).
- A bug found by this E2E — the error card remaining visible after a successful Retry — was fixed by clearing `error` on success and re-verified with the strengthened assertions.

---

## 7. Verification Dataset & Cleanup Notes

The checks ran against the live Neon PostgreSQL database using Phase 12C verification fixtures (counts captured at verification time; `apiMetrics` and `auditLogs` grow with further test traffic):

```json
{"users":6,"farms":6,"ponds":12,"cycles":0,"subs":6,"adminSessions":51,"auditLogs":100,"apiMetrics":801}
```

- Seed script: `backend/tests/manual/seed-neon.ts` — 6 farmer users, 6 ACTIVE farms across 6 districts, 12 ponds, 6 subscriptions (3 `ACTIVE` paid: PRO 299, PRO 299, STANDARD 149 → MRR BDT 747; 3 `TRIALING` FREE), 3 users with `lastActiveAt = now`.
- Verification admin accounts (passwords/TOTP secrets intentionally omitted from documentation):
  - `phase12c-admin@pukurbondhu.test` — `SUPER_ADMIN`, MFA-enrolled, display name `Phase 12C Verification Admin`.
  - `phase12c-content@pukurbondhu.test` — `CONTENT_MANAGER`, no MFA, display name `Phase 12C Content Manager`.
- **Action before production:** rotate/remove both verification accounts and decide whether the seeded demo farmers/farms should be cleared. Do not enable `ADMIN_COOKIE_SECURE=false` in production.

---

## 8. Known Environment Warnings (Non-Blocking)

- `pg` prints a security notice that `sslmode=require` is treated as `verify-full` until `pg` v9; this is a driver deprecation notice, not a test failure. No connection or query failed.
- Node prints `[MODULE_TYPELESS_PACKAGE_JSON]` when running the mobile test script directly; the test result is 13/13 PASS.

---

## 9. Reproducing the Verification

```powershell
# 1) Backend checks
cd backend
npm run typecheck; npm run lint; npm run prisma:validate; npm run build; npm test

# 2) Admin checks
cd ..\admin
npx tsc --noEmit; npm run lint; npm run build

# 3) Start backend (port 4000) and admin production server (port 3120)
#    admin env: PUKURBONDHU_API_ORIGIN=http://127.0.0.1:4000, ADMIN_COOKIE_SECURE=false

# 4) Live cross-checks (from backend/, with PB_ADMIN_* env vars set locally)
node --import tsx tests\manual\verify-dashboard-live.ts
node --import tsx tests\manual\verify-role-restrictions.ts
```
