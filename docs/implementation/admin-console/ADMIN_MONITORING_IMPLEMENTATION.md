# PukurBondhu Admin Console — Monitoring Implementation

**Endpoint:** `GET /api/v1/admin/monitoring/overview` (permission `admin.monitoring.read`)  
**Module:** `backend/src/modules/admin/monitoring/` (`validations`, `dto`, `repository`, `service`, `controller`, thin routes)  
**Also exposed in:** `GET /api/v1/admin/dashboard/system-health` (1-hour API window + external-provider statuses)

## 1. Honesty Principle

No metric is fabricated. Every value is either computed from live database rows or returned with an explicit status (`NO_SAMPLES_IN_WINDOW`, `NOT_CONFIGURED`, `NO_RUNS_RECORDED`). External providers are never simulated.

## 2. Required Metric → Actual Source

| Metric | Source of truth | Behaviour when unavailable |
|---|---|---|
| **API latency** | `ApiRequestMetricLog.durationMs` rows in the requested window (written by `requestContextMiddleware` on every `/api/v1` response finish) | `status: "NO_SAMPLES_IN_WINDOW"`, `avgMs: null`, `p95Ms: null` |
| **API error rate** | Same rows: `statusCode >= 500` divided by total requests; 4xx counted separately | `NO_SAMPLES_IN_WINDOW`, `errorRatePct: null` |
| **Database health** | Live `SELECT 1` round-trip timed with `process.hrtime.bigint()` | Errors propagate to centralized error handler |
| **Sync queue** | `SyncOperation` grouped counts by status → `appliedTotal`, `failedTotal`, `conflictTotal` | `0` counts |
| **Failed synchronization** | Latest 25 `SyncOperation` rows with status `FAILED` or `CONFLICT` (farm, entity type, operation, error message, timestamp) | `[]` |
| **Backup status** | Latest `BackupRecord` (status, provider, createdAt) | `NOT_CONFIGURED` when `CLOUD_BACKUP_BUCKET` absent, else `NO_RUNS_RECORDED` |
| **Storage usage** | `Attachment` aggregate (`COUNT`, `SUM(sizeBytes)`) + `objectStorageProvider` flag from env | counts `0`; provider `NOT_CONFIGURED` |
| **Crash-free sessions** | External provider (Sentry/Crashlytics) via `SENTRY_DSN` | `status: "NOT_CONFIGURED"`, `value: null` (no fake %) |
| **Android ANR** | Google Play Android Vitals via `GOOGLE_PLAY_VITALS_CREDENTIALS` | `status: "NOT_CONFIGURED"`, `value: null` |

## 3. Window Parsing (Legacy-Compatible)

- Query param `hours`: clamped to `[1, 168]`.
- Non-numeric or `0` falls back to `24` (matches pre-refactor behavior, verified in `tests/05`).
- Implemented in `monitoring/validations/monitoring.validation.ts` and executed by `validateQuery`.

## 4. Response Shape

See `ADMIN_API_CONTRACT.md` §8 for the full JSON contract (`windowHours`, `apiLatency`, `apiErrorRate`, `databaseHealth`, `syncQueue`, `failedSynchronization`, `backupStatus`, `storageUsage`, `crashFreeSessions`, `androidAnr`, `requestId`).

## 5. Telemetry Collection Path

`src/common/middleware/request-context.ts` registers a `res.on("finish")` hook that:

1. Generates/echoes `requestId` and sets `x-request-id`.
2. Logs a structured JSON line (`http_request`).
3. Inserts an `ApiRequestMetricLog` row asynchronously for `/api/v1/*` requests: `routeGroup` (`admin` | `mobile` | `system`), `method`, `pathPattern` (UUIDs replaced with `:id`), `statusCode`, `durationMs`, `source` (`ADMIN` | `MOBILE`).

Persistence failures are swallowed after the response so telemetry never breaks client requests.

## 6. Environment Flags

| Env var | Effect |
|---|---|
| `SENTRY_DSN` | `crashFreeSessions.status = CONFIGURED` |
| `GOOGLE_PLAY_VITALS_CREDENTIALS` | `androidAnr.status = CONFIGURED` |
| `CLOUD_BACKUP_BUCKET` | backup provider / trigger status |
| `OBJECT_STORAGE_BUCKET` + `OBJECT_STORAGE_REGION` | `storageUsage.objectStorageProvider = CONFIGURED` |

**Current state:** none of these are configured in the workspace; responses correctly report `NOT_CONFIGURED`.

## 7. Verification

- `tests/04`: monitoring returns `databaseHealth.status = HEALTHY`, `crashFreeSessions.androidAnr/backupStatus = NOT_CONFIGURED`, and real sync/backup state.
- `tests/05`: `hours=abc → 24`, `hours=500 → 168`, `hours=0 → 24`, unauthenticated call → `401`.
- `tests/05`: dashboard `system-health` reports `HEALTHY` and external providers `NOT_CONFIGURED`.
