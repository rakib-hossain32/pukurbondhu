# PukurBondhu Admin Console - AB-05 Admin Analytics Delivery Report

**Phase:** AB-05 (Production-Grade Admin Dashboard and Analytics APIs)
**Date:** 2026-12-19
**Scope:** Admin dashboard analytics (`/api/v1/admin/dashboard/*`) and monitoring overview (`/api/v1/admin/monitoring/overview`)
**Status:** Implemented and verified. AB-06 has not been started.

## 1. Executive Summary

AB-05 replaces in-memory dashboard/monitoring aggregation with bounded, permission-aware SQL aggregation against the existing PostgreSQL schema. Endpoint paths and legacy response field names are preserved; new fields are additive and explicitly documented.

Key outcomes:

- Every dashboard and monitoring metric now has a documented definition, source, calculation, scope, timezone behavior, RBAC boundary and limitation.
- `api_request_metric_logs` is aggregated with `COUNT`, `AVG` and `percentile_cont(0.95)` in SQL; no request rows are loaded into Node.
- `users`, `farms`, `user_sessions` and `subscriptions` analytics are aggregated with `GROUP BY`, `COUNT(*) FILTER` and timezone-aware `to_char(... AT TIME ZONE ...)` in SQL.
- Date windows are bounded to 365 days, explicit `from`/`to` values are validated, and invalid IANA timezones return `422 VALIDATION_ERROR` instead of silently falling back to UTC.
- `dailyActiveUsers` and `monthlyActiveUsers` now have an upper bound at `window.to`.
- `series[].activeSessions` now counts real `user_sessions` activity (`lastSeenAt`) instead of users created in the window; `series[].activeUsers` is added for distinct active users.
- Subscription money is summed as exact SQL `numeric`, returned as 2-decimal strings for canonical fields, and parsed with BigInt minor-unit arithmetic. `activeMrrBdt` remains a compatible number for BDT data.
- Subscription analytics separates contracted MRR from collected/recognized revenue and reports `collectedRevenue: null`, `recognizedRevenue: null`, `revenueDataStatus: "NO_BILLING_LEDGER"` because no subscription billing ledger exists.
- Subscription currency is derived from `farms.currency`; mixed-currency books are reported per currency via `byCurrency` and are never summed into one number or hardcoded as BDT.
- Dashboard overview queries are permission-gated per domain, so a role without `platform.users.read`, `platform.farms.read`, `platform.subscriptions.read` or `platform.monitoring.read` does not receive - and does not trigger - that domain's aggregate query.
- Monitoring failed-sync error messages are redacted for phone/email/token/secret patterns and truncated to 240 characters.
- Eight additive indexes were added in `0005_ab05_analytics_indexes`; query plans were verified with `EXPLAIN` (with `enable_seqscan = off`) in `tests/11-ab05-admin-analytics.test.ts`.

## 2. Platform Metrics vs Farm Operational Metrics

| Domain | Metrics in AB-05 | Classification |
|---|---|---|
| Users / growth | `registeredUsers`, `dailyActiveUsers`, `monthlyActiveUsers`, `newRegistrations`, user registration/activity series | Platform metric |
| Farms / ponds / cycles | `activeFarms`, `registeredPonds`, `activeCultureCycles`, farm district mix, farm registration series | Farm operational metric (platform-wide rollup) |
| Subscriptions / finance | subscription counts, plan/status mix, contracted MRR by currency | Platform/commercial metric |
| Reliability / monitoring | API sample count, 5xx error rate, latency, p95, sync queue, database ping, backups, storage usage | Platform system metric |
| Audit activity | latest `AdminAuditLog` entries | Platform governance metric |

Farm operational production data (feed, mortality, growth, harvest, sales) is not part of these endpoints and was not invented. `Payment` rows are farm-sale payments and are never treated as subscription revenue.

## 3. Shared Window, Timezone and Precision Semantics

### 3.1 Dashboard window

- `days`: integer 1..365; non-numeric or out-of-range falls back to 30 to preserve the legacy dashboard contract.
- `from` / `to`: ISO-8601 instants. If omitted, `to = now` and `from = to - days * 24h`. Explicit values are validated; malformed values, `from > to`, or a span greater than 365 days return `422 VALIDATION_ERROR`.
- `tz`: validated IANA timezone; defaults to `APP_TIMEZONE` (`Asia/Dhaka`). Invalid values return `422 VALIDATION_ERROR` with `fieldErrors.tz`.
- Database filters (`"createdAt" >= from AND "createdAt" <= to`) are inclusive and operate on UTC instants stored in `TIMESTAMP(3)` columns.
- Series buckets use local calendar dates in `tz`: `to_char((ts AT TIME ZONE 'UTC') AT TIME ZONE $tz, 'YYYY-MM-DD')`. `ts` is Prisma's UTC `timestamp without time zone`; the double conversion interprets it as UTC and projects it into the requested zone.
- Series are sparse (only dates with data) and are zero-filled by the admin chart; `isEmpty` is true when no rows exist.

### 3.2 Monitoring window

- `hours`: 1..168, default 24; non-numeric/0 falls back to 24 (legacy behavior preserved).
- Window is rolling `[now - hours, now]` in UTC instants. Monitoring has no calendar-date grouping.

### 3.3 Monetary precision

- SQL sums `DECIMAL(14,2)` values as PostgreSQL `numeric` and casts the result to `text`.
- `backend/src/common/domain/money.ts` parses decimal text into BigInt minor units (2 dp) and formats exact 2-decimal strings; no floating-point summation occurs.
- Legacy `activeMrrBdt` is derived by parsing the exact BDT decimal string to a JS number for display compatibility. Canonical exact values are `contractedMrr` and `byCurrency[].contractedMrr` strings. A single `DECIMAL(14,2)` value always fits in safe integer cents; a sum beyond `Number.MAX_SAFE_INTEGER` cents would lose display precision in `activeMrrBdt`, while the string fields remain exact.

## 4. Metric Dictionary

### 4.1 `GET /api/v1/admin/dashboard/overview`

Permission: `platform.dashboard.read`. Each metric group is only queried/returned when the actor has the corresponding read permission.

| Metric | Definition | Source / SQL calculation | Scope | RBAC | Timezone | Limitations |
|---|---|---|---|---|---|---|
| `registeredUsers` | Users whose status is not `DELETED` | `COUNT(*)` on `users WHERE status <> 'DELETED'` | Lifetime, current state | `platform.users.read` | Not time-based | Includes `ACTIVE`, `SUSPENDED`, `DELETION_PENDING` |
| `activeFarms` | Farms with status `ACTIVE` | `COUNT(*)` on `farms WHERE status = 'ACTIVE'` | Lifetime, current state | `platform.farms.read` | Not time-based | Excludes `ARCHIVED` |
| `registeredPonds` | Ponds with status `ACTIVE` | `COUNT(*)` on `ponds WHERE status = 'ACTIVE'` | Lifetime, current state | `platform.farms.read` | Not time-based | Field name is legacy; formula counts active ponds only |
| `activeCultureCycles` | Culture cycles with status `ACTIVE` | `COUNT(*)` on `culture_cycles WHERE status = 'ACTIVE'` | Lifetime, current state | `platform.farms.read` | Not time-based | Excludes `CLOSED` |
| `activeSubscriptions` | Subscriptions with status `ACTIVE` | `COUNT(*)` on `subscriptions WHERE status = 'ACTIVE'` | Lifetime, current state | `platform.subscriptions.read` | Not time-based | Current state only; no history |
| `trialSubscriptions` | Subscriptions with status `TRIALING` | `COUNT(*)` on `subscriptions WHERE status = 'TRIALING'` | Lifetime, current state | `platform.subscriptions.read` | Not time-based | Current state only |
| `dailyActiveUsers` | `ACTIVE` users with `lastActiveAt` in `[window.to - 24h, window.to]` | `COUNT(*)` with lower and upper bounds | Rolling 24h ending at `window.to` | `platform.users.read` | Instant-based; not a calendar day | `lastActiveAt` is updated on login/refresh, not every request |
| `monthlyActiveUsers` | `ACTIVE` users with `lastActiveAt` in `[window.to - 30d, window.to]` | `COUNT(*)` with lower and upper bounds | Rolling 30d ending at `window.to` | `platform.users.read` | Instant-based; not a calendar month | Same `lastActiveAt` limitation |
| `newRegistrations` | Users created in `[window.from, window.to]` | `COUNT(*)` on `users WHERE createdAt BETWEEN` | Selected window | `platform.users.read` | Inclusive UTC instants | Includes all statuses, including `DELETED` and `SUSPENDED` |
| `failedSyncCount` | Lifetime `FAILED` + `CONFLICT` sync operations | `COUNT(*)` on `sync_operations WHERE status IN ('FAILED','CONFLICT')` | Lifetime | `platform.monitoring.read` | Not time-based | Legacy field retained as lifetime; see `failedSyncCountInWindow` |
| `failedSyncCountInWindow` | `FAILED` + `CONFLICT` sync operations created in the selected window | `COUNT(*)` with `createdAt BETWEEN` | Selected window | `platform.monitoring.read` | Inclusive UTC instants | Counts operations, not distinct farms/users |
| `apiSampleCount` | Request metric rows in the selected window | `COUNT(*)` on `api_request_metric_logs WHERE createdAt BETWEEN` | Selected window | `platform.monitoring.read` | Inclusive UTC instants | Includes health/monitoring traffic; table has no retention yet |
| `apiErrorRatePct` | `5xx / apiSampleCount * 100`, rounded to 2 decimals | SQL counts `statusCode >= 500` and total; ratio computed in service | Selected window | `platform.monitoring.read` | Inclusive UTC instants | `null` when `apiSampleCount = 0`; 4xx not counted as errors |
| `isEmpty` | True when at least one visible numeric metric exists and all visible numeric metrics are 0 | Service composite over permission-visible metrics | Composite | Derived from visible fields | N/A | A role with no visible metrics receives `false` (preserves prior behavior) |

### 4.2 `GET /api/v1/admin/dashboard/user-analytics`

Permission: `platform.users.read`. Query: shared window params.

| Metric | Definition | Source / SQL calculation | Scope | Timezone | Limitations |
|---|---|---|---|---|---|
| `totalActiveUsers` | Users with status `ACTIVE` | `COUNT(*)` on `users WHERE status = 'ACTIVE'` | Lifetime, current state | Not time-based | Not window-scoped (legacy field) |
| `series[].date` | Local calendar date `YYYY-MM-DD` | `to_char((ts AT TIME ZONE 'UTC') AT TIME ZONE $tz, 'YYYY-MM-DD')` | Dates with activity/registrations in window | Requested `tz` | Sparse series; admin chart zero-fills |
| `series[].registrations` | Users created on that local date | `COUNT(*)` grouped by local `createdAt` date, `createdAt BETWEEN` | Selected window | Local `tz` | Includes all statuses |
| `series[].activeUsers` | `ACTIVE` users whose `lastActiveAt` falls on that local date | `COUNT(*)` grouped by local `lastActiveAt` date, `status = 'ACTIVE'` and `lastActiveAt BETWEEN` | Selected window | Local `tz` | Current status filter, not as-of-date status |
| `series[].activeSessions` | `user_sessions` rows for `ACTIVE` users whose `lastSeenAt` falls on that local date | `COUNT(*)` over `user_sessions JOIN users`, grouped by local `lastSeenAt` date | Selected window | Local `tz` | Counts sessions (one user can have several); includes sessions later revoked; `lastSeenAt` updates on refresh, not every request |
| `isEmpty` | True when `series.length === 0` | Service composite | Selected window | Local `tz` | A user active in window but not created in window still creates a series row via `activeUsers` |

### 4.3 `GET /api/v1/admin/dashboard/farm-analytics`

Permission: `platform.farms.read`. Query: shared window params.

| Metric | Definition | Source / SQL calculation | Scope | Timezone | Limitations |
|---|---|---|---|---|---|
| `totalActiveFarms` | Farms with status `ACTIVE` | `COUNT(*)` on `farms WHERE status = 'ACTIVE'` | Lifetime, current state | Not time-based | Excludes `ARCHIVED` |
| `totalActivePonds` | Ponds with status `ACTIVE` | `COUNT(*)` on `ponds WHERE status = 'ACTIVE'` | Lifetime, current state | Not time-based | Global, not restricted to active farms list |
| `totalActiveCycles` | Culture cycles with status `ACTIVE` | `COUNT(*)` on `culture_cycles WHERE status = 'ACTIVE'` | Lifetime, current state | Not time-based | Excludes `CLOSED` |
| `byDistrict[].district` / `.count` | Active farms grouped by `districtBn` | `GROUP BY "districtBn"` ordered by count desc, district asc, `LIMIT 100` | Lifetime, current state | Not time-based | Free-text Bengali district string; top 100 only; response may omit long-tail districts if >100 distinct values exist |
| `registrationsSeries[].date` / `.count` | Active farms created on that local date | `COUNT(*)` grouped by local `createdAt` date, `status = 'ACTIVE'` and `createdAt BETWEEN` | Selected window | Local `tz` | Farms later archived are excluded even if created in window |
| `isEmpty` | True when `totalActiveFarms === 0` | Service composite | Lifetime | N/A | Ignores ponds/cycles |

### 4.4 `GET /api/v1/admin/dashboard/subscription-analytics`

Permission: `platform.billing.analytics.read`.

| Metric | Definition | Source / SQL calculation | Scope | Timezone | Limitations |
|---|---|---|---|---|---|
| `totalSubscriptions` | All subscription rows | Sum of `GROUP BY status` counts | Lifetime | Not time-based | One subscription per farm (`farmId` unique); no history |
| `byPlan` | Subscription count per plan | `GROUP BY plan` | Lifetime | Not time-based | Plans with zero rows are omitted |
| `byStatus` | Subscription count per status | `GROUP BY status` | Lifetime | Not time-based | Statuses with zero rows are omitted |
| `byCurrency[]` | Per-farm-currency subscription count, active count and contracted MRR | `subscriptions JOIN farms ON farmId`, `GROUP BY farms.currency`, `COUNT(*)`, `COUNT(*) FILTER (WHERE status='ACTIVE')`, `SUM(monthlyPriceBdt) FILTER (WHERE status='ACTIVE')::text` | Lifetime / current state | Not time-based | Assumes `monthlyPriceBdt` is denominated in the farm's currency; `Subscription` has no own currency column |
| `contractedMrr` | Exact 2-decimal contracted monthly recurring revenue from `ACTIVE` subscriptions | Formatted from the single `byCurrency` row when exactly one currency exists; otherwise `null` | Current state | Not time-based | Not billed, collected or recognized revenue |
| `currency` | Single currency across subscription book | Derived from distinct `farms.currency` values; `null` when empty or mixed | Current state | Not time-based | `null` is intentional for empty/mixed books; not hardcoded to BDT |
| `activeMrrBdt` | BDT-denominated contracted MRR from `ACTIVE` subscriptions | Sum of the `BDT` row's `contractedMrr` (0 if none), parsed to number | Current state | Not time-based | Legacy field; in mixed-currency books it is the BDT slice only |
| `collectedRevenue` | Cash actually collected for subscriptions | Always `null` | N/A | N/A | No subscription payment/collection ledger exists; farm-sale `Payment` is not subscription revenue |
| `recognizedRevenue` | Revenue recognized under an accounting policy | Always `null` | N/A | N/A | No invoices, billing periods, deferrals or recognition ledger exist |
| `revenueDataStatus` | Availability marker for collected/recognized revenue | Always `"NO_BILLING_LEDGER"` | N/A | N/A | Honest absence marker, not a fabricated zero |
| `isEmpty` | True when `totalSubscriptions === 0` | Service composite | Lifetime | N/A | - |

### 4.5 `GET /api/v1/admin/dashboard/system-health`

Permission: `platform.monitoring.read`. Fixed rolling window: last hour for API metrics and `*LastHour` sync counters.

| Metric | Definition | Source / SQL calculation | Scope | Timezone | Limitations |
|---|---|---|---|---|---|
| `database.status` / `latencyMs` | Database liveness and ping time | `SELECT 1` measured with `process.hrtime.bigint()`, minimum 1 ms | Request-time sample | Instant | Single sample; no degraded payload when DB is down (request fails) |
| `api.sampleCount` | Request metric rows in last hour | `COUNT(*)` with `createdAt BETWEEN` | Rolling 1h | UTC instants | Includes health/monitoring traffic |
| `api.errorRatePct` | `5xx / sampleCount * 100`, 2 decimals | SQL 5xx count / SQL sample count | Rolling 1h | UTC instants | `null` when no samples |
| `api.avgLatencyMs` | Mean `durationMs`, rounded | `AVG("durationMs")` in SQL, `Math.round` in service | Rolling 1h | UTC instants | Mean only; no p95 on this endpoint |
| `sync.failedCount` / `conflictCount` | Lifetime `FAILED` / `CONFLICT` sync operations | `COUNT(*) FILTER` on `sync_operations` | Lifetime | Not time-based | Legacy lifetime counters |
| `sync.failedLastHour` / `conflictLastHour` | `FAILED` / `CONFLICT` sync operations in last hour | `COUNT(*) FILTER` with `createdAt BETWEEN` | Rolling 1h | UTC instants | Counts operations, not distinct farms/users |
| `backups.status` / `lastBackupAt` | Latest `BackupRecord` status and `createdAt`, or `NOT_CONFIGURED` | `backupRecord.findFirst({ orderBy: { createdAt: 'desc' } })` | Latest row | ISO UTC | Record-only backup metadata; does not prove restorability (AB-PERF-01) |
| `externalProviders.*` | `CONFIGURED` / `NOT_CONFIGURED` from env presence | `env.integrations` | Configuration state | N/A | No live provider probe |

### 4.6 `GET /api/v1/admin/dashboard/recent-activities`

Permission: `platform.audit.read`; before/after details require `platform.audit.details.read`.

| Metric | Definition | Source | Scope | Limitations |
|---|---|---|---|---|
| `activities[]` | Latest admin audit entries with admin display name and role code | `AuditLogsService.getRecentAuditLogs(limit, { includeDetails })` | Latest rows ordered by `createdAt` desc | No cursor pagination; window params are not applied |
| `limit` | `min(50, max(1, Number(limit) || 10))` | Validation helper | Bounded 1..50 | Legacy behavior preserved |
| `isEmpty` | True when no audit rows | Service composite | N/A | - |

### 4.7 `GET /api/v1/admin/monitoring/overview`

Permission: `platform.monitoring.read`. Query: `hours` (1..168, default 24).

| Metric | Definition | Source / SQL calculation | Scope | Timezone | Limitations |
|---|---|---|---|---|---|
| `windowHours` | Normalized `hours` input | Validation | Request | N/A | Non-numeric/0 -> 24; >168 -> 168 |
| `apiLatency.status` | `MEASURED` when samples exist, else `NO_SAMPLES_IN_WINDOW` | Composite | Window | UTC instants | - |
| `apiLatency.sampleCount` | Request metric rows in window | `COUNT(*)` with `createdAt BETWEEN` | Rolling hours | UTC instants | Includes health/monitoring traffic; unbounded table growth (no retention yet) |
| `apiLatency.avgMs` | Mean `durationMs`, rounded | `AVG("durationMs")::double precision` in SQL, `Math.round` | Rolling hours | UTC instants | `null` when no samples |
| `apiLatency.p95Ms` | 95th percentile of `durationMs`, rounded | `percentile_cont(0.95) WITHIN GROUP (ORDER BY "durationMs")` in SQL | Rolling hours | UTC instants | Uses linear interpolation (not nearest-rank); rounded to nearest ms |
| `apiErrorRate.status` | `MEASURED` or `NO_SAMPLES_IN_WINDOW` | Composite | Window | UTC instants | - |
| `apiErrorRate.totalRequests` | Request metric rows in window | `COUNT(*)` | Rolling hours | UTC instants | Same as `apiLatency.sampleCount` |
| `apiErrorRate.serverError5xx` | Requests with `statusCode >= 500` | `COUNT(*) FILTER` | Rolling hours | UTC instants | - |
| `apiErrorRate.clientError4xx` | Requests with `400 <= statusCode < 500` | `COUNT(*) FILTER` | Rolling hours | UTC instants | - |
| `apiErrorRate.errorRatePct` | `5xx / totalRequests * 100`, 2 decimals | Service ratio over SQL counts | Rolling hours | UTC instants | `null` when no samples |
| `databaseHealth.status` / `pingLatencyMs` | Database liveness and ping time | `SELECT 1`, min 1 ms | Request-time sample | Instant | Single sample |
| `syncQueue.*Total` | Lifetime `APPLIED` / `FAILED` / `CONFLICT` sync operations | `GROUP BY status`, `COUNT(*)` | Lifetime | Not time-based | Legacy lifetime counters |
| `syncQueue.*InWindow` | `APPLIED` / `FAILED` / `CONFLICT` sync operations created in the rolling window | `COUNT(*) FILTER (WHERE createdAt BETWEEN)` in the same grouped query | Rolling hours | UTC instants | Counts operations, not distinct farms/users |
| `failedSynchronization[]` | Latest 25 `FAILED`/`CONFLICT` sync operations | Prisma `findMany` with `take: 25`, ordered `createdAt desc` | Latest 25 rows (all-time) | ISO UTC | Not window-filtered (legacy); includes internal `farmId`; `errorMessage` redacted and truncated to 240 chars |
| `failedSynchronization[].errorMessage` | Sanitized error text | `redactSensitiveText`: redacts email, BD/international phone, Bearer/JWT, secret assignments, 32+ hex tokens; truncates | Per row | N/A | Pattern-based; may miss unusual secret formats |
| `backupStatus.status` / `provider` / `lastBackupAt` | Latest backup record, or `NO_RUNS_RECORDED`/`NOT_CONFIGURED` | `backupRecord.findFirst` + env | Latest row | ISO UTC | Record-only; no restore verification |
| `storageUsage.attachmentCount` / `attachmentBytes` | Count and total bytes of attachment metadata | Prisma aggregate `_count.id`, `_sum.sizeBytes` | Lifetime | Not time-based | Global table aggregate; no per-farm breakdown |
| `storageUsage.objectStorageProvider` | Env configuration state | `env.integrations.objectStorageConfigured` | Config state | N/A | No live probe |
| `crashFreeSessions` / `androidAnr` | Env configuration state with `value: null` | `env.integrations` | Config state | N/A | No Sentry/Crashlytics or Play Vitals integration; never fabricates a value |

## 5. API Contract Summary

Full request/response contracts are maintained in `docs/implementation/admin-console/ADMIN_API_CONTRACT.md` (sections 3 and 8). Endpoint paths and legacy response field names are unchanged; all AB-05 response additions are additive.

| Endpoint | Permission(s) | Query | Boundedness |
|---|---|---|---|
| `GET /api/v1/admin/dashboard/overview` | `platform.dashboard.read`; fields gated by `platform.users.read`, `platform.farms.read`, `platform.subscriptions.read`, `platform.monitoring.read` | shared window (`days`/`from`/`to`/`tz`) | Max 365-day span; DAU/MAU bounded on both ends; only permitted domain queries execute |
| `GET /api/v1/admin/dashboard/user-analytics` | `platform.users.read` | shared window | Max 365-day span; SQL daily buckets |
| `GET /api/v1/admin/dashboard/farm-analytics` | `platform.farms.read` | shared window | Max 365-day span; district list capped at top 100 |
| `GET /api/v1/admin/dashboard/subscription-analytics` | `platform.billing.analytics.read` | none | Small current-state aggregates; no row loads |
| `GET /api/v1/admin/dashboard/system-health` | `platform.monitoring.read` | none | Fixed last-hour API window; latest-row lookups |
| `GET /api/v1/admin/dashboard/recent-activities` | `platform.audit.read` (details require `platform.audit.details.read`) | `limit` 1..50 | Latest-N only |
| `GET /api/v1/admin/monitoring/overview` | `platform.monitoring.read` | `hours` 1..168 (default 24) | Rolling window max 168 hours; failed-sync list capped at 25 |

Contract-level additions in AB-05:

- `user-analytics.series[]` adds `activeUsers`; `activeSessions` is redefined to real `user_sessions` activity.
- `overview.metrics` adds `failedSyncCountInWindow` and `apiSampleCount`; omitted domains are absent rather than zeroed.
- `subscription-analytics` adds `currency`, `contractedMrr`, `byCurrency`, `collectedRevenue`, `recognizedRevenue`, `revenueDataStatus`.
- `monitoring.syncQueue` adds `appliedInWindow`, `failedInWindow`, `conflictInWindow`.
- Dashboard window validation errors use the existing `422 VALIDATION_ERROR` envelope.

## 6. Query Analysis and Performance Findings

### 6.1 Before vs after

| Area | Before (AB-01 audit baseline) | After (AB-05) |
|---|---|---|
| Dashboard overview | Separate `count`/`findMany` calls including a full `api_request_metric_logs` row load for the window; JS filter for 5xx | Per-domain SQL aggregates using `COUNT(*)` and `COUNT(*) FILTER`; monitoring API error counts computed in SQL; unpermitted domain queries are skipped |
| DAU / MAU | `lastActiveAt >= dayAgo` / `thirtyDaysAgo` with no upper bound, so future-dated activity could be counted | Both bounded: `lastActiveAt >= start AND lastActiveAt <= window.to` |
| User analytics | Loaded all users created in the window with `findMany`, bucketed dates in JS, and counted active sessions from `lastActiveAt` | Single SQL query groups registrations, active users and `user_sessions` activity by local date in `tz` |
| Farm analytics | Loaded all farms with `findMany` and aggregated districts/daily counts in JS | SQL totals, `GROUP BY district LIMIT 100`, and SQL local-day registration buckets |
| Subscription analytics | Loaded all subscription rows with `findMany`, summed prices in JS, returned a single BDT-labelled number | SQL `GROUP BY plan/status/currency` with `SUM(...) FILTER`; exact `numeric` sums returned as strings; currency derived from `farms.currency` |
| System health | Loaded API metric rows for the last hour and filtered in JS | SQL API aggregate (count, 5xx, avg); sync counts use `GROUP BY` plus `COUNT(*) FILTER` for last-hour counts |
| Monitoring overview | Loaded every request log in the window and sorted all durations in memory for p95; loaded all sync rows for status counts | SQL `AVG`, `percentile_cont(0.95) WITHIN GROUP (ORDER BY "durationMs")`, and one `GROUP BY status` query returning lifetime and window counts via `FILTER` |
| Failed sync errors | Raw `errorMessage` returned to admins | `redactSensitiveText` removes emails, phones, Bearer/JWT tokens, secret assignments and 32+ hex tokens, then truncates to 240 characters |
| Series timezone handling | JS date-key conversion with silent UTC fallback on invalid `tz` | Validated IANA timezone; SQL `to_char((ts AT TIME ZONE 'UTC') AT TIME ZONE $tz, 'YYYY-MM-DD')` |
| Money precision | JS `Number` addition of Decimal values | SQL `numeric` sums formatted to exact 2-decimal strings; BigInt minor-unit helpers in `common/domain/money.ts` for derived arithmetic |

### 6.2 SQL techniques used

- `COUNT(*) FILTER (WHERE ...)` to obtain multiple conditional counts in one table pass.
- `GROUP BY` for status, plan, currency, district and local-date buckets.
- `AVG("durationMs")::double precision` and `percentile_cont(0.95) WITHIN GROUP (ORDER BY "durationMs")` in PostgreSQL for latency metrics.
- `SUM("monthlyPriceBdt") FILTER (WHERE "status" = 'ACTIVE')::text` to keep exact numeric precision through the driver.
- Timezone projection with `to_char((ts AT TIME ZONE 'UTC') AT TIME ZONE $tz, 'YYYY-MM-DD')` so buckets follow the requested local calendar day.
- Shared `apiRequestMetricReadRepository` (`database/repositories/request-metrics-read.repository.ts`) owns the API request aggregate query used by both dashboard and monitoring.

### 6.3 Indexes and query plans

Additive migration `backend/prisma/migrations/0005_ab05_analytics_indexes/migration.sql` (no data or column changes):

| Index | Supports |
|---|---|
| `users_status_lastActiveAt_idx` | DAU/MAU and active-user series |
| `users_createdAt_idx` | Registration counts and local-day registration buckets |
| `user_sessions_lastSeenAt_idx` | Session activity series |
| `farms_status_createdAt_idx` | Active-farm counts and registration series |
| `ponds_status_idx` | Active pond count |
| `culture_cycles_status_idx` | Active culture-cycle count |
| `subscriptions_status_idx` | Subscription status/plan aggregation |
| `admin_audit_logs_createdAt_idx` | Recent audit activity ordering |

`EXPLAIN` plans were asserted in `tests/11-ab05-admin-analytics.test.ts` with `enable_seqscan = off` to confirm index eligibility:

- Active users -> `users_status_lastActiveAt_idx` (Index Only Scan)
- User registrations -> `users_createdAt_idx`
- Session activity -> `user_sessions_lastSeenAt_idx`
- Active farm registrations -> `farms_status_createdAt_idx` (Index Only Scan)
- API metrics window -> `api_request_metric_logs_createdAt_idx`
- Recent audit -> `admin_audit_logs_createdAt_idx` (Index Only Scan)

### 6.4 Remaining performance limits

- `api_request_metric_logs` has no retention policy or partitioning; aggregates remain bounded by window, but table growth is unbounded.
- No caching or read model was introduced; each dashboard request executes live aggregates.
- No database statement timeout is configured in this phase.
- Monitoring API metrics include health-check and monitoring traffic.
- `farm-analytics.byDistrict` is capped at the top 100 districts; longer tails are omitted.
- `failedSynchronization` remains the latest 25 all-time rows, not a window-filtered list, and still includes internal `farmId`.
- Subscription MRR is a current-state snapshot; no subscription history or billing-period table exists.

## 7. Verification and Test Results

Commands run from `backend/`:

| Command | Result |
|---|---|
| `npm run typecheck` | Passed (strict TypeScript) |
| `npm run lint` | Passed |
| `npm run prisma:validate` | Passed |
| `npm run build` | Passed |
| `npm test` | Passed: 20 test files / 68 tests |
| `npx vitest run tests/11-ab05-admin-analytics.test.ts` | Passed: 7/7 (also included in the full suite) |

AB-05 test coverage in `backend/tests/11-ab05-admin-analytics.test.ts`:

1. SQL aggregation accuracy, bounded windows, local-day timezone buckets (`Asia/Dhaka` vs `UTC`) and inclusive endpoints.
2. Honest zero-data states: no fabricated revenue, rates or averages.
3. Monetary precision (`0.10 + 0.20 = 0.30`, large values) and currency derivation / mixed-currency handling.
4. Granular RBAC: `CONTENT_MANAGER` and `SUPPORT_AGENT` denied finance, monitoring and audit; finance/operations boundaries verified.
5. Monitoring percentiles, windowed sync counts, error redaction/truncation, storage and backup states.
6. Large-dataset bounds (300 users, 120 farms, 150 API metrics, 40 sync rows) and `EXPLAIN` index-plan checks.
7. Validation: invalid timezone, malformed/reversed/too-wide ranges return `422`; `days=999` preserves the legacy fallback to 30.

Compatibility verification: no mobile API routes, contracts or response shapes were changed. Admin dashboard/monitoring paths and legacy response fields are preserved; AB-05 additions are additive. One earlier full-suite run showed an intermittent failure in the pre-existing AB-04 RBAC test (`tests/10-ab04-platform-rbac-authorization.test.ts`, `support_access_grants_approved_separation_check`); an isolated rerun and subsequent full runs passed, so it was not caused by AB-05 changes.

## 8. Changed Files Inventory

### New files

- `backend/src/common/domain/money.ts` — exact decimal/minor-unit helpers.
- `backend/src/common/validation/timezone.ts` — IANA timezone validation.
- `backend/src/common/security/redact-text.ts` — sensitive-text redaction and truncation.
- `backend/src/database/repositories/request-metrics-read.repository.ts` — shared SQL API-metrics aggregate.
- `backend/prisma/migrations/0005_ab05_analytics_indexes/migration.sql` — eight additive indexes.
- `backend/tests/11-ab05-admin-analytics.test.ts` — AB-05 accuracy, RBAC, performance and validation tests.
- `docs/implementation/admin-console/AB-05_ADMIN_ANALYTICS_REPORT.md` — this report.

### Modified files

- `backend/prisma/schema.prisma` — matching `@@index` declarations for the additive indexes.
- `backend/tests/01-database-and-immutability.test.ts` — migration expectation includes `0005_ab05_analytics_indexes`.
- `backend/src/modules/admin/dashboard/dashboard.routes.ts` — granular `platform.*` permissions per endpoint.
- `backend/src/modules/admin/dashboard/controllers/dashboard.controller.ts` — passes authenticated actor to service for permission-gated aggregates.
- `backend/src/modules/admin/dashboard/validations/dashboard.validation.ts` — bounded/validated window and timezone.
- `backend/src/modules/admin/dashboard/repositories/dashboard.repository.ts` — bounded SQL aggregates.
- `backend/src/modules/admin/dashboard/services/dashboard.service.ts` — permission-gated orchestration, exact money, honest revenue states.
- `backend/src/modules/admin/dashboard/dto/dashboard.dto.ts` — additive response fields.
- `backend/src/modules/admin/dashboard/mappers/dashboard.mapper.ts` — removed silent UTC date-key fallback.
- `backend/src/modules/admin/monitoring/monitoring.routes.ts` — `platform.monitoring.read` permission.
- `backend/src/modules/admin/monitoring/repositories/monitoring.repository.ts` — SQL API aggregate and grouped sync counts.
- `backend/src/modules/admin/monitoring/services/monitoring.service.ts` — SQL percentile, windowed sync counts, error redaction.
- `backend/src/modules/admin/monitoring/dto/monitoring.dto.ts` — additive windowed sync fields.
- `docs/implementation/admin-console/ADMIN_API_CONTRACT.md` — dashboard/monitoring contract updates.

## 9. Unresolved Issues and Known Limitations

- No subscription billing ledger exists. `collectedRevenue` and `recognizedRevenue` are intentionally `null` with `revenueDataStatus: "NO_BILLING_LEDGER"`. `Payment` rows are farm-sale payments and are never used as subscription revenue.
- The admin frontend/BFF still expects `currency: "BDT"` and does not yet consume `contractedMrr` / `byCurrency`; mixed-currency display needs a frontend follow-up.
- `failedSynchronization` remains latest-25 all-time and includes internal `farmId`; only `errorMessage` redaction was added.
- External provider metrics (crash-free sessions, ANR, cloud backup) remain env-configuration flags, not live probes.
- Backup `VERIFIED` is record-only metadata; restore verification is outside AB-05.
- No API metric retention/partitioning, caching/read model or statement timeout was added in AB-05.
- Subscription currency is derived from `farms.currency` because `Subscription` has no currency column; the `monthlyPriceBdt` field name is legacy and mixed-currency MRR is never summed across currencies.
- `recent-activities` still has no cursor pagination and does not apply the window parameters beyond `limit`.

## 10. AB-06 Readiness Assessment

AB-05 establishes the analytics foundation needed for the next phase:

- Every dashboard/monitoring metric has a documented definition, source, calculation, timezone behavior, permission boundary and limitation.
- Queries are bounded SQL aggregates with verified index eligibility and exact monetary handling.
- Permission-gated domain queries prevent content/support roles from triggering or receiving finance and restricted system metrics.
- An automated AB-05 test suite covers accuracy, timezones, zero states, precision, RBAC, bounds and query plans.

Items AB-06 should account for before expanding analytics or revenue reporting:

- A real subscription billing/invoice/payment ledger is required before any collected or recognized revenue metric can be produced.
- Retention/partitioning for `api_request_metric_logs` and a read-model/caching decision should be evaluated as traffic grows.
- Frontend/BFF consumption of `contractedMrr`, `byCurrency` and mixed-currency semantics needs a coordinated UI update.
- Real provider probes and backup restore verification remain separate reliability workstreams.

AB-06 has not been started.
