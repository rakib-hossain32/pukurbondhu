# PukurBondhu - Admin Analytics Data Dictionary

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Every metric returned by the Admin dashboard and monitoring overview
**Mode:** Read-only audit. Formulas below describe the code as implemented, not a proposed finance definition.

> **Post-AB-05 note:** This document is the AB-01 read-only audit baseline. The implemented AB-05 behavior, metric dictionary, SQL calculations and limitations are documented in `docs/implementation/admin-console/AB-05_ADMIN_ANALYTICS_REPORT.md` and `docs/implementation/admin-console/ADMIN_API_CONTRACT.md`.

## 1. Executive Verdict

Admin analytics are **partially implemented**. Most values are sourced from authoritative Prisma tables rather than hardcoded numbers, but the implementation has material definition, correctness, authorization, and performance gaps:

- All six dashboard endpoints share `admin.dashboard.read`, leaking financial, health, and audit activity data to roles that should not receive it.
- `subscription-analytics` calculates `activeMrrBdt` by summing `monthlyPriceBdt` for `ACTIVE` subscriptions. This is **not** recognized revenue, collected revenue, outstanding balance, or refund-adjusted revenue.
- `user-analytics.activeSessions` counts users with `lastActiveAt`, not sessions or distinct active users.
- Several metrics are all-time counts while others are window-scoped; the API does not label the difference consistently.
- Queries load rows and aggregate in JavaScript (`User.findMany`, `Farm.findMany`, `Subscription.findMany`, `ApiRequestMetricLog.findMany`), with no SQL aggregation, caching, or query timeout.
- Date windows are lenient and accept arbitrary `from`/`to`; invalid `tz` silently falls back to UTC date slicing.
- `recent-activities` ignores the date window except for `limit` and returns audit `beforeJson`/`afterJson` without audit permission.
- Monitoring computes p95 in memory over every request log in the window and does not provide background-job or system-error data.

## 2. Shared Window and Timezone Semantics

Reference: `backend/src/modules/admin/dashboard/validations/dashboard.validation.ts`, `backend/src/modules/admin/dashboard/mappers/dashboard.mapper.ts`.

| Rule | Implemented behavior | Risk |
|---|---|---|
| Default window | `days = 30`; `to = now`; `from = to - days * 24h` | Calendar-day boundaries are not used for DB filtering |
| `days` range | 1..365; non-numeric/out-of-range falls back to 30; floor applied | Invalid input is silently normalized rather than rejected |
| `from` / `to` | Any parseable date string accepted; `from` can be after `to`; no maximum span enforcement | Expensive or nonsensical windows possible |
| `tz` | Query `tz` or `env.appTimezone`; `Intl.DateTimeFormat('en-CA', { timeZone })` | Invalid timezone is not rejected; catch falls back to `date.toISOString().slice(0,10)` (UTC) |
| DB range boundaries | Prisma `gte` / `lte` on UTC `Date` timestamps | Inclusive endpoints; DST boundaries are not aligned to local midnight |
| Bucketing | Local date key `YYYY-MM-DD` from the configured timezone | Window filter is UTC timestamp based while buckets are local-date based |

## 3. Dashboard Overview Metrics

Endpoint: `GET /api/v1/admin/dashboard/overview` (`backend/src/modules/admin/dashboard/services/dashboard.service.ts:27-97`, `repositories/dashboard.repository.ts:10-42`).

| Metric | Definition as implemented | Source / filter | Scope | Known defect / caution |
|---|---|---|---|---|
| `registeredUsers` | Count of users whose status is not `DELETED` | `User.count({ status: { not: DELETED } })` | All-time | Includes suspended/deletion-pending users; name suggests all registrations |
| `activeFarms` | Count of farms with `status = ACTIVE` | `Farm.count({ status: ACTIVE })` | All-time | Excludes inactive/archived farms |
| `registeredPonds` | Count of ponds with `status = ACTIVE` | `Pond.count({ status: ACTIVE })` | All-time | Name says registered, formula counts active only |
| `activeCultureCycles` | Count of cycles with `status = ACTIVE` | `CultureCycle.count({ status: ACTIVE })` | All-time | No date/window filter |
| `activeSubscriptions` | Count of subscriptions with `status = ACTIVE` | `Subscription.count({ status: ACTIVE })` | All-time | Current state only |
| `trialSubscriptions` | Count of subscriptions with `status = TRIALING` | `Subscription.count({ status: TRIALING })` | All-time | Current state only |
| `dailyActiveUsers` | Count of `ACTIVE` users with `lastActiveAt >= window.to - 24h` | `User.count` with `status: ACTIVE`, `lastActiveAt.gte(dayAgo)` | Rolling 24h relative to `window.to` | No upper bound (`lastActiveAt <= to` absent); future timestamps would count; not calendar day |
| `monthlyActiveUsers` | Count of `ACTIVE` users with `lastActiveAt >= window.to - 30d` | `User.count` with `status: ACTIVE`, `lastActiveAt.gte(thirtyDaysAgo)` | Rolling 30d relative to `window.to` | No upper bound; not calendar month |
| `newRegistrations` | Count of users created in `[from, to]` | `User.count({ createdAt: { gte: from, lte: to } })` | Selected window | Includes all statuses, including deleted |
| `failedSyncCount` | Count of sync operations with status `FAILED` or `CONFLICT` | `SyncOperation.count` | All-time | Not scoped to selected window; name implies recent failures |
| `apiErrorRatePct` | `5xx / total * 100`, rounded to 2 decimals | `ApiRequestMetricLog` created in `[from, to]` | Selected window | Loads all rows; no sampling; includes health/monitoring calls |
| `apiSampleCount` | Number of request metric rows in window | Same as above | Selected window | Grows unbounded; not an independent sample estimator |
| `isEmpty` | True when registeredUsers, activeFarms, registeredPonds, and activeSubscriptions are all 0 | Composite | All-time | Ignores cycles, trials, sync failures, and metrics |

## 4. User Analytics Metrics

Endpoint: `GET /api/v1/admin/dashboard/user-analytics` (`dashboard.service.ts:99-146`, `dashboard.repository.ts:44-54`).

| Metric | Definition as implemented | Source / filter | Known defect |
|---|---|---|---|
| `totalActiveUsers` | Count of users with `status = ACTIVE` | `User.count({ status: ACTIVE })` | All-time; not window-scoped |
| `series[].registrations` | Count of users created in window, grouped by local creation date | `User.findMany({ createdAt: gte/lte })` | Includes all statuses (including `DELETED`); loads full rows |
| `series[].activeSessions` | Count of users **created in the window** whose `lastActiveAt` falls in the window, grouped by local last-active date | Same `usersInWindow` set | Misnamed: counts users, not sessions; excludes older users active in the window |
| `series[].date` | Local `YYYY-MM-DD` key using `Intl.DateTimeFormat` | Mapper | Silent UTC fallback for invalid `tz`; no zero-filled date series |
| `isEmpty` | True when `series.length === 0` | Composite | Users active but not created in window are excluded |

## 5. Farm Analytics Metrics

Endpoint: `GET /api/v1/admin/dashboard/farm-analytics` (`dashboard.service.ts:148-190`, `dashboard.repository.ts:56-66`).

| Metric | Definition as implemented | Source / filter | Known defect |
|---|---|---|---|
| `totalActiveFarms` | Count of ACTIVE farms | `Farm.findMany({ status: ACTIVE })` length | Loads all active farms into memory; all-time |
| `totalActivePonds` | Count of ACTIVE ponds | `Pond.count({ status: ACTIVE })` | All-time; not limited to active farms in the list |
| `totalActiveCycles` | Count of ACTIVE culture cycles | `CultureCycle.count({ status: ACTIVE })` | All-time |
| `byDistrict[].count` | Count of ACTIVE farms grouped by `districtBn` | In-memory map over all active farms | District key is Bengali string; no canonical district code |
| `registrationsSeries[].count` | ACTIVE farms created in window, grouped by local creation date | In-memory filter over active farms | Excludes farms now inactive even if created in window; no zero-fill |
| `isEmpty` | True when `farms.length === 0` | Composite | Ignores pond/cycle counts |

## 6. Subscription Analytics Metrics

Endpoint: `GET /api/v1/admin/dashboard/subscription-analytics` (`dashboard.service.ts:192-216`, `dashboard.repository.ts:68-72`).

| Metric | Definition as implemented | Source / filter | Known defect |
|---|---|---|---|
| `totalSubscriptions` | Count of all subscription rows | `Subscription.findMany` length | One subscription per farm due unique `farmId`; no history |
| `activeMrrBdt` | Sum of `monthlyPriceBdt` for subscriptions with `status = ACTIVE`; rounded to 2 decimals | `Number(sub.monthlyPriceBdt)` in JS | Not recognized revenue; no payments, invoices, discounts, taxes, proration, refunds, chargebacks, outstanding, or collection timing; floating-point conversion |
| `currency` | Literal `BDT` | Hardcoded | No multi-currency support |
| `byPlan` | Count by `plan` for all subscriptions | In-memory map | Includes canceled/expired/trialing |
| `byStatus` | Count by `status` for all subscriptions | In-memory map | Current state only |
| `isEmpty` | True when `subscriptions.length === 0` | Composite | Does not distinguish no billing data from no subscriptions |

### Required Finance Definitions (Not Yet Implemented)

These concepts must be separate before the dashboard is presented as revenue analytics:

- **Contracted MRR:** sum of active plan prices normalized to monthly, excluding taxes/discounts, with effective-date rules.
- **Billed revenue:** issued invoices in period.
- **Collected revenue:** successful payments received in period.
- **Outstanding:** billed minus collected.
- **Refunded:** approved/executed refunds in period.
- **Recognized revenue:** accounting policy over service period, not payment date alone.

No subscription invoice/payment/refund ledger exists in `schema.prisma`; `Payment` is a farm-sale payment model.

## 7. System Health Dashboard Metrics

Endpoint: `GET /api/v1/admin/dashboard/system-health` (`dashboard.service.ts:218-267`, `dashboard.repository.ts:74-89`).

| Metric | Definition as implemented | Source / filter | Known defect |
|---|---|---|---|
| `database.status` | Literal `HEALTHY` after `SELECT 1` succeeds | Prisma `$queryRaw` | Any failure throws and returns generic 500; no degraded/unhealthy payload |
| `database.latencyMs` | Round-trip duration, minimum 1 ms | `process.hrtime.bigint()` | Single sample; no percentile |
| `api.sampleCount` | Number of metric rows in last 1 hour | `ApiRequestMetricLog` | In-memory load; unbounded |
| `api.errorRatePct` | 5xx / sampleCount * 100, 2 decimals | Same | Includes internal health/monitoring traffic |
| `api.avgLatencyMs` | Arithmetic mean of `durationMs`, rounded | Same | Mean only; no p95/p99 |
| `sync.failedCount` | All-time count of `SyncOperation.status = FAILED` | `SyncOperation.count` | Not limited to last hour |
| `sync.conflictCount` | All-time count of `SyncOperation.status = CONFLICT` | `SyncOperation.count` | Not limited to last hour |
| `backups.status` / `lastBackupAt` | Latest `BackupRecord` status and createdAt, or `NOT_CONFIGURED` | `BackupRecord.findFirst` | `VERIFIED` is recorded without actual backup upload/verification when bucket env exists |
| `externalProviders.*` | `CONFIGURED` / `NOT_CONFIGURED` from env presence | `env.integrations` | No live provider health probe |

## 8. Recent Activities Metrics

Endpoint: `GET /api/v1/admin/dashboard/recent-activities` (`dashboard.service.ts:269-284`; `dashboard.repository.ts:91-105`).

| Field | Definition as implemented | Known defect |
|---|---|---|
| `activities` | Latest `AdminAuditLog` rows with admin displayName/role, mapped to full audit DTO | Includes `beforeJson`/`afterJson`; no field-level scoping; requires only `admin.dashboard.read` |
| `limit` | `min(50, max(1, Number(query.limit ?? 10) || 10))` | `days`/`from`/`to` are ignored; no cursor pagination |
| `isEmpty` | True when no audit rows | - |

## 9. Monitoring Overview Metrics

Endpoint: `GET /api/v1/admin/monitoring/overview` (`backend/src/modules/admin/monitoring/services/monitoring.service.ts`, `repositories/monitoring.repository.ts`, `validations/monitoring.validation.ts`).

| Metric | Definition as implemented | Source / filter | Known defect |
|---|---|---|---|
| `windowHours` | `hours` input default 24, clamped 1..168 | `MonitoringOverviewQuerySchema` | Any non-numeric becomes 24; no validation error |
| `apiLatency.sampleCount` | Number of request logs since `now - hours` | `ApiRequestMetricLog.findMany` | Loads all rows; includes health/monitoring |
| `apiLatency.avgMs` | Arithmetic mean of `durationMs`, rounded | In-memory | No weighted/time-bucket view |
| `apiLatency.p95Ms` | Nearest-rank p95: sorted index `ceil(0.95 * n) - 1` | In-memory sort | CPU/memory cost; not SQL percentile |
| `apiLatency.status` | `MEASURED` or `NO_SAMPLES_IN_WINDOW` | Composite | - |
| `apiErrorRate.totalRequests` | Total request logs in window | Same | - |
| `apiErrorRate.serverError5xx` | Count status >= 500 | Same | - |
| `apiErrorRate.clientError4xx` | Count 400..499 | Same | - |
| `apiErrorRate.errorRatePct` | 5xx / total * 100, 2 decimals | Same | - |
| `databaseHealth.pingLatencyMs` | `SELECT 1` duration, min 1 ms | Prisma raw query | Single sample |
| `syncQueue.appliedTotal` / `failedTotal` / `conflictTotal` | All-time `SyncOperation` counts grouped by status | Prisma `groupBy` | Not window-scoped |
| `failedSynchronization[]` | Latest 25 `FAILED` or `CONFLICT` sync operations | Prisma `findMany` with `take: 25` | Includes raw `errorMessage`; no redaction or pagination; exposes `farmId` |
| `backupStatus` | Latest `BackupRecord` status/provider/createdAt, or `NO_RUNS_RECORDED`/`NOT_CONFIGURED` | Prisma `findFirst` + env | Record-only backup; no verification evidence |
| `storageUsage.attachmentCount` | Count of `Attachment` rows | Prisma aggregate | All-time |
| `storageUsage.attachmentBytes` | Sum of `Attachment.sizeBytes` | Prisma aggregate | All-time; `Number` conversion |
| `storageUsage.objectStorageProvider` | `CONFIGURED` / `NOT_CONFIGURED` from env | `env.integrations` | No live check |
| `crashFreeSessions.value` | Always `null` | Env-configured status only | No Sentry/Crashlytics query |
| `androidAnr.value` | Always `null` | Env-configured status only | No Play Vitals query |

## 10. Source Tables and Index Coverage

| Table | Used by | Existing index coverage | Performance concern |
|---|---|---|---|
| `users` | overview, user analytics, users list | `[status, createdAt]`, `[lastActiveAt]` | `status != DELETED` count and `lastActiveAt >=` may scan; analytics loads rows |
| `farms` | overview, farm analytics, farms list | `[ownerUserId, status]`, `[districtBn, status]`, `[createdAt]` | Farm analytics loads all ACTIVE farms without date filter |
| `ponds` / `culture_cycles` | overview, farm analytics | `[farmId, status]` | Global ACTIVE counts may scan |
| `subscriptions` | overview, subscription analytics | `[plan, status]`, `[endAt]`, unique `farmId` | Loads all subscriptions into JS; no billing ledger |
| `sync_operations` | overview, dashboard health, monitoring | `[farmId, cursor]`, `[status, createdAt]` | All-time failed/conflict counts; failed list top 25 |
| `api_request_metric_logs` | overview, dashboard health, monitoring | `[createdAt]`, `[routeGroup, statusCode, createdAt]` | Unbounded growth; full range rows loaded into memory; no retention |
| `admin_audit_logs` | recent activities, audit API | `[adminId, createdAt]`, `[action, createdAt]`, `[targetType, targetId]` | Latest query fine; targetId filter not exposed |
| `attachments` | monitoring | `[farmId, ownerEntityType, ownerEntityId]` | Global aggregate may scan |
| `backup_records` | dashboard health, monitoring, backup API | `[status, createdAt]` | Latest query fine |

## 11. Findings

| ID | Priority | Finding | Evidence | Required action |
|---|---|---|---|---|
| `AB-AN-01` | P1 | Dashboard permission leaks financial, health, and audit data | `dashboard.routes.ts:10-35`; `RBAC-POLICY-01/02/03/04` | Split permissions and field scopes; remove `beforeJson`/`afterJson` from dashboard activity |
| `AB-AN-02` | P1 | `activeMrrBdt` is not authoritative revenue | `dashboard.service.ts:176-204`; no billing models | Add billing ledger and separate contracted MRR, billed, collected, outstanding, refunded, recognized revenue |
| `AB-AN-03` | P1 | `activeSessions` misnamed and undercounts active users | `dashboard.service.ts:109-143` | Rename to activeUsersCreatedInWindow or compute distinct active users/sessions correctly |
| `AB-AN-04` | P2 | All-time and window-scoped metrics mixed without labels | `dashboard.repository.ts:16-34` | Define explicit scope per metric and document in contract |
| `AB-AN-05` | P2 | Lenient window/timezone validation and silent UTC fallback | `dashboard.validation.ts`; `dashboard.mapper.ts` | Validate timezone with IANA list, reject invalid ranges, align boundaries to local day |
| `AB-AN-06` | P2 | JS aggregation over full tables and unbounded metric logs | `dashboard.repository.ts:37-91`; `monitoring.repository.ts` | Use SQL aggregates, bounded queries, caching, retention/partitioning, query timeouts |
| `AB-AN-07` | P2 | p95 computed in memory; monitoring lacks jobs/errors/integration probes | `monitoring.service.ts` | Move to aggregate/percentile query, add job/error/integration health |
| `AB-AN-08` | P2 | Decimal money converted to JS Number | `dashboard.service.ts:186` | Sum Decimal in SQL or decimal-safe arithmetic |
| `AB-AN-09` | P2 | DAU/MAU lack upper bound and use rolling windows labeled as daily/monthly | `dashboard.repository.ts:21-29` | Bound `lastActiveAt` to `[from, to]` and define calendar vs rolling semantics |
| `AB-AN-10` | P2 | Monitoring failed sync exposes raw error messages/farmId | `monitoring.repository.ts`; DTO | Redact secrets/PII from error messages and restrict permission |

## 12. Requirement Classification

| Requirement | Classification |
|---|---|
| Authoritative database sources | `PARTIALLY IMPLEMENTED` (DB sources used, but billing authority missing) |
| Correct date and timezone boundaries | `PARTIALLY IMPLEMENTED` (lenient windows, silent fallback, mixed scopes) |
| Currency consistency | `PARTIALLY IMPLEMENTED` (BDT hardcoded; no multi-currency billing) |
| Aggregation correctness | `IMPLEMENTED BUT DEFECTIVE` (`activeSessions`, `activeMrrBdt`, all-time/window mixing) |
| Efficient SQL queries | `MISSING` (row loads + JS aggregation) |
| Pagination for large datasets | `MISSING` for analytics/recent activities beyond fixed limits |
| Appropriate indexes | `PARTIALLY IMPLEMENTED` (good base indexes; global counts/range scans need review) |
| Protection against expensive unrestricted queries | `MISSING` (lenient ranges, no timeout/caching) |
| Caching where freshness permits | `MISSING` |
| No fabricated/hardcoded statistics | `IMPLEMENTED AND VERIFIED` |
| Revenue distinguished from payments/refunds/outstanding | `MISSING` |

## 13. Target Analytics Contract

Before production:

1. Define each metric in an approved data dictionary with explicit scope, grain, timezone, currency, and source.
2. Separate permissions: summary, finance analytics, monitoring, audit activity.
3. Move financial calculations to Decimal SQL aggregates backed by a subscription billing ledger.
4. Add date/time validation, local-day boundaries, zero-filled series, and explicit `window.from`/`window.to` semantics.
5. Add SQL percentile/aggregate queries, materialized/read-model caching with freshness metadata, query timeouts, and metric retention.
6. Add tests comparing each metric against seeded authoritative records, including timezone/DST boundaries and deleted/suspended states.


