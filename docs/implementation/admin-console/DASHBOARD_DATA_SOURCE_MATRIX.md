# PukurBondhu Admin Console — Dashboard Data Source Matrix

**Phase:** 12C  
> **AB-04 authorization update (2026-12-19):** Legacy `admin.*` names in this historical Phase 12C matrix are superseded by `platform.*`: `admin.dashboard.read` -> `platform.dashboard.read`, `admin.farms.read` -> `platform.farms.read`, `admin.users.read` -> `platform.users.read`, `admin.subscriptions.read` -> `platform.subscriptions.read`, `admin.monitoring.read` -> `platform.monitoring.read`, and `admin.audit.read` -> `platform.audit.read`. Finance analytics requires `platform.billing.analytics.read`; audit `beforeJson`/`afterJson` require `platform.audit.details.read`. The BFF now skips unauthorized sections and returns capability flags consumed by the UI. See `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md`.

**Date:** 2026-12-18  
**Scope:** Overview dashboard (`/`) — every rendered metric, chart, health row, table and activity item, traced from UI element to database source and state handling.

---

> **Post-AB-05 note:** This matrix reflects the Phase 12C pre-refactor implementation. AB-05 replaced JS aggregation with bounded SQL aggregates and granular `platform.*` permissions; see `docs/implementation/admin-console/AB-05_ADMIN_ANALYTICS_REPORT.md` and `docs/implementation/admin-console/ADMIN_API_CONTRACT.md` for current behavior.

## 1. Transport Chain

| Layer | Location | Behaviour |
| :--- | :--- | :--- |
| Browser fetch | `admin/src/features/overview/components/pukurbondhu-overview.tsx` | `GET /api/admin/dashboard?days=N` with `cache: "no-store"`, `credentials: "same-origin"`. |
| Next BFF route | `admin/src/app/api/admin/dashboard/route.ts` → `admin/src/server/dashboard.ts` | Reads `pb_admin_session` cookie; `401 NO_SESSION` if absent/expired; normalizes `days` to `1..365` (default 30). |
| Server aggregation | `admin/src/lib/server/dashboard-service.ts` | Parallel `callBackendWithSession` calls with bearer token, `cache: "no-store"`, 8 s timeout, `tz=Asia/Dhaka`; returns `{ ok: true, admin, data }` or upstream failure. |
| Backend API | `backend/src/modules/admin/dashboard/*` | `requireAdminAuth` + route-specific `platform.*` permissions (`platform.dashboard.read`, `platform.users.read`, `platform.farms.read`, `platform.billing.analytics.read`, `platform.monitoring.read`, `platform.audit.read`); `/farms` requires `platform.farms.read`. |
| Database | PostgreSQL (Prisma 7) | Live aggregate queries listed per element below. |

---

## 2. KPI Cards

Backend endpoint: `GET /api/v1/admin/dashboard/overview?days=N&tz=Asia/Dhaka` → `metrics` object.

| UI card | Response field | Database source / aggregation | Footnote / secondary text | Empty & error behaviour |
| :--- | :--- | :--- | :--- | :--- |
| **Registered Users** | `metrics.registeredUsers` | `User.count({ where: { status: { not: "DELETED" } } })` | `All roles (non-deleted)` | `0` when none; cards hidden on request failure (error card shown). |
| **Active Users (24h)** | `metrics.dailyActiveUsers` | `User.count({ where: { status: "ACTIVE", lastActiveAt >= window.to − 24h } })` | `Active in last 24h` | `0` when none. |
| **Active Farms** | `metrics.activeFarms` | `Farm.count({ where: { status: "ACTIVE" } })` | `Status ACTIVE` | `0` when none. |
| **Total Ponds** | `metrics.registeredPonds` + `metrics.activeCultureCycles` | `Pond.count({ where: { status: "ACTIVE" } })`; `CultureCycle.count({ where: { status: "ACTIVE" } })` | `{activeCultureCycles} active cycles` | `0` / `0 active cycles`. |
| **Active Subscriptions** | `metrics.activeSubscriptions` + `metrics.trialSubscriptions` | `Subscription.count({ where: { status: "ACTIVE" } })`; `Subscription.count({ where: { status: "TRIALING" } })` | `{trialSubscriptions} trialing` | `0` / `0 trialing`. |
| **New Registrations** | `metrics.newRegistrations` | `User.count({ where: { createdAt: { gte: window.from, lte: window.to } } })` | `Within {days}-day window` | `0` when none; changes with selected range. |
| **Monthly Active Users** | `metrics.monthlyActiveUsers` | `User.count({ where: { status: "ACTIVE", lastActiveAt >= window.to − 30d } })` | `Active in last 30 days` | `0` when none. |
| **Monthly Recurring Revenue** | `subscription.activeMrrBdt`, `subscription.currency`, `subscription.totalSubscriptions` (from `/dashboard/subscription-analytics`) | Sum of `Subscription.monthlyPriceBdt` where `status = "ACTIVE"`, rounded to 2 dp on the backend | `From {totalSubscriptions} subscriptions` | `BDT 0` when no active subscriptions; client only formats the value. |

Card chrome: `data-slot="card"`, `Live` badge on each card, no comparison/delta chip (`delta: null`).

---

## 3. Charts and Visualizations

| UI element | Backend endpoint | Response fields consumed | Database source / aggregation | Empty / unavailable behaviour |
| :--- | :--- | :--- | :--- | :--- |
| **Active sessions / New registrations** (area chart with metric toggle) | `GET /dashboard/user-analytics?days=N&tz=Asia/Dhaka` + `metrics.dailyActiveUsers`, `metrics.monthlyActiveUsers` from `/dashboard/overview` | `series[].date`, `series[].registrations`, `series[].activeSessions`; badge `DAU {dailyActiveUsers} · MAU {monthlyActiveUsers} ({ratio}%)` | Backend loads `User` rows with `createdAt` inside the window, buckets `createdAt` by Asia/Dhaka date (`registrations`) and buckets `lastActiveAt` (when inside the window) as `activeSessions`; `totalActiveUsers` = active user count. | Chart zero-fills every date of the selected range; if no points exist the card shows "No user activity recorded in this window." |
| **Subscription mix** (donut) | `GET /dashboard/subscription-analytics` | `byPlan` (plan → count), `totalSubscriptions`, `activeMrrBdt`, `currency` | `Subscription.findMany()` grouped in the service by `plan` (and `status` for the unused payload maps); active MRR summed from `monthlyPriceBdt` where `status = "ACTIVE"`. | No subscriptions → "No subscription data yet."; share percentages are computed from backend counts only. |
| **Farm growth** (bar chart) | `GET /dashboard/farm-analytics?days=N&tz=Asia/Dhaka` | `registrationsSeries[].date`, `count` | `Farm.findMany({ status: "ACTIVE" })`; entries with `createdAt` inside the window bucketed by Asia/Dhaka date. | No rows → "No farm registrations in this window." |
| **API error rate** (trend card, no synthetic line) | `GET /dashboard/system-health` (1-hour metrics) | `health.api.sampleCount`, `health.api.errorRatePct`, `health.api.avgLatencyMs` | `ApiRequestMetricLog.findMany({ createdAt >= now − 1h })`; rate = `statusCode >= 500` count / total × 100 (2 dp). | `sampleCount = 0` → "No API telemetry samples were recorded in the last hour."; `sampleCount > 0` → "Daily error-rate history is not exposed by the backend; the live 1-hour rate is shown above." Badge tone: `<1%` Healthy, `≥1%` Degraded, `≥5%` Critical, no samples Unknown. |

---

## 4. Platform Health Rows

Card: `Platform health` (`PlatformHealthList`), overall badge from the API error-rate tone (`Healthy` / `Degraded` / `Critical` / `Unknown`). All rows come from `GET /api/v1/admin/dashboard/system-health`.

| Row | Response field(s) | Derived display | Database / source | Tone rule |
| :--- | :--- | :--- | :--- | :--- |
| **API status** | `api.sampleCount`, `api.errorRatePct` | `{sampleCount} samples in last hour` → `Healthy` / `Degraded` / `Critical` / `Unknown` | `ApiRequestMetricLog` (last hour) | Same thresholds as API error rate; `Unknown` when 0 samples. |
| **API latency** | `api.avgLatencyMs` | `{avgLatencyMs} ms` or `Unavailable` | Mean `durationMs` over last-hour `ApiRequestMetricLog` rows (rounded, backend) | Healthy when available; Unknown when `null`. |
| **Error rate** | `api.errorRatePct`, `api.sampleCount` | `{errorRatePct}%` or `Unavailable`; detail `HTTP 5xx share of {n} requests (last hour)` | `statusCode >= 500` share of last-hour samples | Same as API status. |
| **Database status** | `database.status`, `database.latencyMs` | `Healthy` (when `HEALTHY`) + `PostgreSQL ping {latencyMs} ms` | Live `SELECT 1` ping measured with `process.hrtime.bigint()` (minimum 1 ms) | Healthy / Unknown. |
| **Sync queue** | `sync.conflictCount`, `sync.failedCount` | `Healthy` or `Degraded`; detail `{conflicts} conflicts · {failed} failed` | `SyncOperation.count({ status: "CONFLICT" })`, `SyncOperation.count({ status: "FAILED" })` | Degraded if either count > 0. |
| **Failed sync jobs** | `sync.failedCount` | Integer count; detail `Sync operations in FAILED state` | `SyncOperation.count({ status: "FAILED" })` | Degraded if > 0, else Healthy. |
| **Crash & ANR telemetry** | `externalProviders.crashFreeSessions.status`, `externalProviders.androidAnr.status` | `Configured` only when both are `CONFIGURED`, else `Not configured`; detail names each provider state | Environment flags `SENTRY_DSN` and `GOOGLE_PLAY_VITALS_CREDENTIALS` mapped to `CONFIGURED` / `NOT_CONFIGURED` | Healthy when configured; Not configured otherwise. |
| **Backup status** | `backups.status`, `backups.lastBackupAt` | Status text (`VERIFIED`, `FAILED`, `NOT_CONFIGURED`, or raw) and `Last run {date}` / `No recorded backup runs` | Latest `BackupRecord` ordered by `createdAt desc`; default `NOT_CONFIGURED` when none | `VERIFIED` → Healthy, `FAILED` → Critical, otherwise Not configured. |
| **Cloud backup provider** | `externalProviders.cloudBackup.status` | `Configured` or `Not configured` | Environment flag `CLOUD_BACKUP_BUCKET` → `CONFIGURED` / `NOT_CONFIGURED` | Healthy when configured; Not configured otherwise. |

---

## 5. Tables, Activity Feed and Shell

| UI element | Backend endpoint | Response fields consumed | Database source / aggregation | Permission / empty behaviour |
| :--- | :--- | :--- | :--- | :--- |
| **Recent farm registrations** table | `GET /api/v1/admin/farms?page=1&pageSize=5` (only called when `admin.farms.read` is present in `/auth/me`) | `farms[].nameBn`, `nameEn`, `districtBn`, `status`, `_count.ponds`, `subscription.plan`; `total` | `Farm.findMany` ordered `createdAt desc` with `_count` of ponds and current subscription relation; `total` = all farms. | Without `admin.farms.read`: BFF skips the call, returns `recentFarms: []`, `recentFarmsTotal: 0`; card shows "Farm registry access is not granted to your role", hides table and "View all farms". With permission and no rows: "No farms registered yet." |
| **Recent administrative activities** feed | `GET /api/v1/admin/dashboard/recent-activities?limit=8` | `activities[].id`, `action`, `targetType`, `result`, `createdAt`, `admin.displayName`, `admin.role.code` | `AdminAuditLog.findMany({ take: 8, orderBy: { createdAt: "desc" } })` with admin + role relation. | Empty: "No administrative activity recorded yet." Result `SUCCESS` → secondary badge; `DENIED`/`FAILURE` → destructive badge. Requires `admin.dashboard.read` (backend guard). |
| **Header role badge, account menu identity** | `GET /api/v1/admin/auth/me` called from the server component `AdminShellFrame` (streamed under `<Suspense>`) and again inside the dashboard BFF payload for permission gating | `admin.displayName`, `admin.roleCode`, `admin.email`, `admin.permissions` | `AdminAccount` + `AdminRole` after session re-validation; admin audit / session checks inside `requireAdminAuth`. | No/invalid session → header shows `Signed out`, menu shows "Not signed in" / "Sign in". Authenticated → role code (e.g. `SUPER ADMIN`) and identity. |
| **Platform Overview header strip** | Aggregated from `/dashboard/overview` + `/dashboard/system-health` | `rangeDays`, `isEmpty`, `metrics.database` via `health.database.status`, `health.api.sampleCount` | — | `isEmpty` → "no platform records exist yet" subtitle and empty-state banner; otherwise live subtitle with range, DB status and last-hour API sample count. |
| **Toolbar timestamp** | Client-generated on successful BFF response | `data.generatedAt` (set in `dashboard-service.ts` when the response is assembled) | — | Displays `Updated HH:MM`; absent while showing an error state. |

---

## 6. State Matrix

| Condition | BFF response | UI state | Figures shown? |
| :--- | :--- | :--- | :--- |
| No session cookie / expired cookie | `401 { ok: false, code: "NO_SESSION", … }` | "Administrator sign-in required" + Sign in / Retry | No |
| Backend 401 (revoked/expired token) | Upstream status/code passed through | "Administrator sign-in required" | No |
| Backend 403 (missing `admin.dashboard.read`) | `403 { code: "ADMIN_PERMISSION_DENIED", … }` | "Permission denied" | No |
| Backend 5xx / network / timeout | 5xx, or `504 BACKEND_TIMEOUT`, or client `NETWORK_ERROR` | "Dashboard data unavailable" + code/status/message + Retry | No |
| Empty database | `200` with `data.isEmpty: true` | Zeroed KPIs, empty notices on charts/tables/feed, explicit empty banner | Zeroes only |
| Role lacks `platform.farms.read` | `200`; `recentFarms: []`, `recentFarmsTotal: 0` | Farm card permission notice; all other permitted dashboard data still loads | Yes (no farm rows) |
| Successful refresh after failure | `200` | Error state cleared; live dashboard restored | Yes |
| In-flight refresh / range change | Pending | Refresh button disabled/spinning; layout preserved | Yes (until new response) |
| Request reordered by range switch | — | Older response discarded via `requestCounter` | Latest range only |

---

## 7. Backend Fields Present in the View Model but Not Rendered

For transparency, the BFF payload includes fields that the current Overview layout does not display:

- `farmByDistrict` (`/dashboard/farm-analytics`) — available for a future district chart (Phase 12D or later).
- `subscription.byStatus` (`/dashboard/subscription-analytics`) — available for status breakdowns; the donut uses `byPlan`.
- `metrics.failedSyncCount` (`/dashboard/overview`) and `metrics.apiErrorRatePct` / `metrics.apiSampleCount` (window-based) — the health card displays the live 1-hour equivalents from `/dashboard/system-health`.
- `recentFarms[].upazilaBn`, `recentFarms[].subscriptionStatus`, `activities[].targetId` — carried in the payload; the table/feed render district, plan, status, action, target type, actor, time and result.
- `window` (`from`, `to`, `timezone`) from the analytics endpoints — the BFF forwards the resolved range days; the UI displays the range in copy.

No unrendered field is replaced with fabricated UI values.

---

## 8. Role Permission Matrix (Verified)

| Capability | `SUPER_ADMIN` | `CONTENT_MANAGER` |
| :--- | :--- | :--- |
| `platform.dashboard.read` (dashboard overview + BFF dashboard); other sections require their domain permissions | Yes | Yes (overview only; restricted sections skipped) |
| `admin.farms.read` (`/farms` and recent farm rows) | Yes | No — request skipped by BFF; backend would return `403 ADMIN_PERMISSION_DENIED` |
| Dashboard BFF payload | 200 with 8 KPIs, charts, health, 5 farms, 8 activities | 200 with 8 KPIs, charts, health, 0 farms/0 total, 8 activities |
| Export JSON button | Visible | Visible (gated on `platform.dashboard.read`) |
