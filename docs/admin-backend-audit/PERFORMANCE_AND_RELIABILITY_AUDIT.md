# PukurBondhu - Performance and Reliability Audit

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Query performance, database connections, rate limiting, timeouts, error handling, logging, health checks, background jobs, retries, idempotency, backups, and graceful shutdown
**Mode:** Read-only static audit plus existing test evidence. No load test or production database benchmark was run.

## 1. Executive Verdict

The backend has sound low-level building blocks (central error handler, JSON logging with redaction, request IDs, Helmet/CORS, Prisma singleton, graceful close hook), but its operational reliability is **not production-ready**.

Verified strengths:

- Central error middleware maps `AppError`, Zod, common Prisma errors, and audit immutability to structured JSON with `requestId` (`backend/src/common/middleware/error-handler.ts`).
- JSON console logging redacts sensitive keys through `redactSensitiveObject` (`backend/src/common/logging/logger.ts`).
- Request correlation accepts or generates `x-request-id`, sets the response header, and records request metrics (`request-context.ts`).
- `helmet()` and CORS allowlisting are enabled (`app.ts:47-59`).
- Prisma is a singleton with a `pg` Pool and is closed on shutdown (`prisma-client.ts`; `server.ts:18-25`).
- `SIGINT`/`SIGTERM` trigger `server.close()` and `closePrisma()`.
- Centralized rate limiters exist for Admin auth, mobile OTP, and general API traffic (`rate-limiter.ts`).
- Mobile writes for expenses/feed/farms use transactional idempotency (`idempotency.ts`).

Verified production blockers and material risks:

- **P0 false backup assurance:** `POST /admin/backup/trigger` writes a `BackupRecord` with `status = VERIFIED` and `completedAt = now` whenever `CLOUD_BACKUP_BUCKET` is configured, without uploading, verifying, or restoring anything (`backup.service.ts:41-78`). This can create false confidence in disaster recovery.
- **P1 notification dispatch is not real:** campaign dispatch creates in-app `Notification` rows and marks push `SENT` when FCM env is present, but no FCM provider call is made (`content.repository.ts:117-158`).
- **P1 analytics/performance:** dashboard and monitoring load all relevant rows into JavaScript and aggregate in memory; `ApiRequestMetricLog` grows without retention; p95 is computed by sorting all rows.
- **P1 no request/query timeouts:** slow clients and expensive analytics can hold connections indefinitely.
- **P1 in-memory rate limiting:** per-process counters with no shared store and no `trust proxy`.
- **P2 connection/shutdown hardening:** default `pg` pool settings with no max/idle/connection timeout; shutdown has no forced-exit deadline; no `unhandledRejection`/`uncaughtException` handlers.
- **P2 health/job gaps:** `/api/v1/health` is liveness-only and does not check DB; no background-job system, retries, backoff, dead-letter queue, or system-error store.
- **P2 observability gaps:** no APM/Sentry SDK integration; monitoring only reports env configuration booleans for Sentry/Play Vitals.

## 2. Runtime and Connection Management

| Concern | Verified implementation | Assessment |
|---|---|---|
| Prisma singleton | Lazy `getPrisma()` with `PrismaPg` and `pg.Pool` | Good single-client pattern |
| Pool configuration | `new Pool({ connectionString: env.databaseUrl })` only (`prisma-client.ts:25`) | No explicit `max`, `idleTimeoutMillis`, `connectionTimeoutMillis`, or statement timeout |
| Disconnect | `closePrisma()` disconnects Prisma and ends pool | Good; called on shutdown |
| Test client | `setPrismaClient()` injects PGlite client | Good testability |
| Server listen | `app.listen(env.port)` with startup log | Good |
| Shutdown | `SIGINT`/`SIGTERM` -> `server.close` -> `closePrisma` -> `process.exit(0)` | No forced timeout, no `closeAllConnections`, no signal deduplication |
| Process errors | No `unhandledRejection` or `uncaughtException` handlers | Unhandled async failures may crash or leave inconsistent state |
| Node/Express limits | No `headersTimeout`, `requestTimeout`, `keepAliveTimeout`, or body-parser error mapping | Slow client/resource exhaustion risk |

## 3. Query and Analytics Performance

### 3.1 Verified Hot Paths

| Path | Current query pattern | Risk |
|---|---|---|
| `GET /dashboard/overview` | Parallel `count` queries plus `apiRequestMetricLog.findMany` for the entire window | Metric table grows without bound; all rows transferred to Node |
| `GET /dashboard/user-analytics` | `user.findMany` for users created in window + active count | Full row load; JS bucketing; no SQL `date_trunc`/timezone aggregation |
| `GET /dashboard/farm-analytics` | `farm.findMany` for all ACTIVE farms + two global counts | Loads all active farms; JS district/date grouping |
| `GET /dashboard/subscription-analytics` | `subscription.findMany` of all rows | JS grouping; `Decimal` converted to `Number` |
| `GET /dashboard/system-health` | `apiRequestMetricLog.findMany` for last hour + counts + latest backup | Loads all request rows; mean computed in JS |
| `GET /monitoring/overview` | `apiRequestMetricLog.findMany` + sync groupBy + top 25 failures + attachment aggregate | Loads all request rows; JS sort for p95; unbounded table |
| User/farm/support/audit lists | `count` + paginated `findMany` with `skip/take` | Reasonable for page sizes, but offset pagination degrades at high offsets and lacks sort indexes |
| Subscription/content/backup lists | Fixed `take: 50` | No pagination or cursor; cannot retrieve older records |
| Support ticket create | `Date.now().toString().slice(-6)` ticket number | Collision risk under concurrency |
| Campaign dispatch | Loads first 500 active users and `createMany` notifications in one transaction | No batching/queue/retry; repeat dispatch duplicates; ignores targeting |

### 3.2 Index and Query Plan Observations

- Existing indexes cover many farm-scoped and time-series queries (`[farmId, status]`, `[status, createdAt]`, `[createdAt]`, `[farmId, occurredAt]`).
- Global analytics filters such as `User.status != DELETED`, `lastActiveAt >=`, `Subscription.status = ACTIVE`, and `ApiRequestMetricLog.createdAt >=` may scan substantial portions of tables; no `EXPLAIN (ANALYZE, BUFFERS)` evidence or load test exists.
- No query timeouts or `statement_timeout`; a single expensive analytics query can consume a connection.
- No caching/read models; every dashboard request recomputes from source tables.
- No measured performance targets, SLOs, or load-test results were provided. Performance claims beyond static risk are unverified.

### 3.3 Request Metric Amplification

`request-context.ts:33-57` writes an `ApiRequestMetricLog` row for every `/api/v1` response, including `/api/v1/health` and `/api/v1/admin/monitoring/overview` itself. The comment mentions skipping synthetic metric writes if needed, but no skip logic exists. Monitoring and health checks therefore generate more metric rows, and there is no sampling, retention, or cleanup.

## 4. Rate Limiting, Timeouts, and Idempotency

### 4.1 Rate Limiting

- `adminAuthRateLimiter`: 15 requests / 15 minutes (60 in test), applied to login/MFA enroll/MFA verify.
- `apiGeneralRateLimiter`: 180 requests / minute (500 in test), applied to all `/api/v1`.
- `mobileOtpRateLimiter`: 10 requests / 10 minutes (50 in test).
- All use default in-memory store; no Redis/shared store; no `trust proxy`; no route-specific limits for analytics, exports, backup trigger, or support inspection.
- Login lockout (5 failures / 15 minutes) is account-level and works independently of IP limiter.

### 4.2 Timeouts

- No HTTP server timeout configuration.
- No Prisma query/statement timeout.
- No route-specific timeout middleware.
- No maximum dashboard window span (`from`/`to` can be arbitrary; `days` is capped only when `from` is absent).
- No forced shutdown timeout; a stuck keep-alive/request can block `server.close`.

### 4.3 Idempotency and Concurrency

- Mobile expenses/feed/farms use `runWithIdempotency` with payload hash and stored response; no TTL/cleanup.
- No Admin idempotency support.
- Verified concurrency/idempotency defects: repeated campaign dispatch duplicates notifications (`API-21`); repeated terminal deletion decision writes duplicate audit (`PRIV-09`); support ticket number collision risk; no distributed lock for grant/approval workflows.

## 5. Health Checks and Observability

### 5.1 Health Endpoints

- `GET /api/v1/health` returns status, service, timezone, requestId without touching DB (`app.ts:63-70`). This is a liveness probe only.
- Dashboard `system-health` and monitoring `overview` run `SELECT 1` and measure latency. If DB fails, the request fails with 500 rather than returning a degraded health object.
- No separate readiness/liveness endpoints, dependency checks (FCM/SMS/object storage), or version/build metadata.

### 5.2 Logging and Tracing

- `logger` writes JSON to console with `ts`, `level`, `message`, and redacted `meta`.
- `request-context` logs `http_request` with requestId, method, path, statusCode, durationMs.
- No log level configuration, sampling, log rotation, or external aggregation integration.
- No OpenTelemetry/APM spans; no correlation propagation into background work (none exists) or external calls.
- Error logger logs `err.message`; redaction applies to meta keys, not arbitrary message contents.

### 5.3 Monitoring Coverage

- API latency/error metrics, DB ping, sync counts/failures, attachment storage, latest backup, and env-config booleans exist.
- Missing: background job status, system error groups/events, live integration health, queue depth, retry counts, connection pool stats, process memory/CPU, disk usage, and alerting.
- Sentry/Play Vitals/crash-free/ANR are reported only as `CONFIGURED`/`NOT_CONFIGURED` with `value: null`; no live integration.

## 6. Background Jobs, Retries, and External Integrations

- Static search found no queue, worker, cron, scheduler, or retry framework in `backend/src`.
- Notification campaign dispatch is synchronous in the HTTP request; it inserts in-app notification rows for up to 500 active users and updates campaign status. No actual FCM push is sent, and there is no delivery worker, retry, dead-letter, or per-recipient tracking (`content.repository.ts:117-158`).
- Backup trigger is synchronous and record-only (`backup.service.ts:41-78`). When `CLOUD_BACKUP_BUCKET` is configured it immediately records `VERIFIED` with `completedAt = now`; it does not upload a snapshot, compute a checksum, verify restoration, schedule retention, or expose restore.
- No circuit breaker or timeout for external providers. FCM/Sentry/Play Vitals/object storage/cloud backup integrations are configuration flags only, not live clients in the inspected code.
- Support SLA is a static `+4h` timestamp on ticket creation; no breach detector, escalation worker, or notification.
- No retry/backoff for audit writes, metric writes, or external notifications. Audit failures propagate to callers after business changes may have committed.

## 7. Backup and Recovery

### 7.1 Verified Implementation

- `GET /admin/backup/status`: env configured flag, total recorded runs, latest `BackupRecord`.
- `GET /admin/backup/history`: latest 50 `BackupRecord` rows.
- `POST /admin/backup/trigger`: creates a `BackupRecord`; returns 201 with `VERIFIED` if env flag is true, otherwise 200 with `NOT_CONFIGURED`.

### 7.2 Verified Gaps

- No actual database/object-storage backup job, snapshot creation, encryption, checksum, upload, restore test, or verification evidence.
- Marking `VERIFIED` from an environment flag is misleading and is a **P0 reliability/data-integrity risk**.
- No backup schedule, retention policy, restore API, restore approval, RPO/RTO definition, or disaster-recovery runbook.
- No test proves backup data can be restored.
- No monitoring alert when backups are stale or fail.

## 8. Error Handling and Graceful Degradation

- Central handler covers known errors and returns generic 500 for unknown errors with `requestId`.
- Malformed/oversized JSON returns 500 (`API-17`/`API-18`), which misclassifies client errors.
- CORS rejection bubbles to generic handling instead of a controlled 403.
- DB failure in dashboard/monitoring returns 500; no degraded health payload or 503 `SERVICE_UNAVAILABLE` contract.
- No retry hints or `Retry-After` behavior beyond the rate-limiter default response.
- No read-only/degraded mode or circuit breaker when dependencies fail.

## 9. Findings

| ID | Priority | Finding | Evidence | Required action |
|---|---|---|---|---|
| `AB-PERF-01` | P0 | Backup is marked `VERIFIED` without actual backup/verification | `backup.service.ts:41-78` | Remove false verification; implement real backup job, checksum, restore test, and only then mark verified |
| `AB-PERF-02` | P1 | Campaign push is not actually delivered; status `SENT` is based on env presence | `content.service.ts:117-145`; `content.repository.ts:117-158` | Integrate provider, per-recipient delivery state, retries, and honest status |
| `AB-PERF-03` | P1 | Full-row JS aggregation for analytics and monitoring | `dashboard.repository.ts`; `monitoring.service.ts` | Move to SQL aggregates/percentiles, bounded windows, caching/read models |
| `AB-PERF-04` | P1 | No HTTP/query timeouts or max analytics span | `server.ts`; `dashboard.validation.ts`; Prisma | Configure server/statement/route timeouts and span limits |
| `AB-PERF-05` | P1 | In-memory rate limiter without shared store or `trust proxy` | `rate-limiter.ts`; `app.ts` | Distributed store, trusted proxy configuration, sensitive-route limits |
| `AB-PERF-06` | P2 | Unbounded `ApiRequestMetricLog` growth and request amplification | `request-context.ts:33-57`; schema | Sampling/retention/partitioning; skip health/monitoring self-metrics or label them |
| `AB-PERF-07` | P2 | Default `pg` pool settings; no pool observability | `prisma-client.ts:25` | Configure pool max/idle/connection timeout and expose safe pool metrics |
| `AB-PERF-08` | P2 | Shutdown can hang; no process error handlers | `server.ts:18-25` | Add forced shutdown deadline, signal dedupe, `unhandledRejection`/`uncaughtException` logging |
| `AB-PERF-09` | P2 | Health endpoint is liveness-only; no readiness/dependency check | `app.ts:63-70`; monitoring service | Add readiness endpoint with DB and critical dependency checks, without secrets |
| `AB-PERF-10` | P2 | No background job/retry/backoff/dead-letter infrastructure | Static search; campaign/backup services | Add durable job runner/queue for notifications, backups, retention, verification |
| `AB-PERF-11` | P2 | No Admin idempotency; mobile idempotency records never expire | `idempotency.ts`; Admin routes | Add Admin `Idempotency-Key` and TTL cleanup for records |
| `AB-PERF-12` | P2 | No APM/external error tracking or structured log pipeline | `logger.ts`; monitoring env flags | Add OpenTelemetry/Sentry-compatible instrumentation and log aggregation with redaction |
| `AB-PERF-13` | P2 | Support ticket number collision risk | `support.service.ts:54` | Use DB sequence/UUID-derived number with unique constraint |
| `AB-PERF-14` | P2 | No query-plan/load/soak tests or SLO evidence | Test inventory (15 unit/integration files) | Add EXPLAIN review, load tests, SLOs, alert thresholds |
| `AB-PERF-15` | P3 | No graceful degraded/read-only mode | Error handler/services | Add dependency circuit breakers and degraded responses where business-safe |

## 10. Requirement Classification

| Requirement | Classification |
|---|---|
| Centralized error handling | `PARTIALLY IMPLEMENTED` (known errors mapped; parser/CORS misclassified) |
| Structured logging | `IMPLEMENTED AND VERIFIED` (JSON console + key redaction) |
| Request correlation | `IMPLEMENTED AND VERIFIED` (`x-request-id` + requestId fields) |
| Rate limiting | `PARTIALLY IMPLEMENTED` (in-memory, no shared store/trust proxy) |
| Input validation | `PARTIALLY IMPLEMENTED` (Zod broadly; lenient dashboard/monitoring) |
| Authentication security | `IMPLEMENTED BUT DEFECTIVE` (see authentication audit) |
| CORS | `IMPLEMENTED AND VERIFIED` (allowlist + credentials); error mapping partial |
| Secure headers | `IMPLEMENTED AND VERIFIED` (`helmet()`) |
| Database connection management | `PARTIALLY IMPLEMENTED` (singleton/pool exists; defaults/no timeouts/observability) |
| Graceful shutdown | `PARTIALLY IMPLEMENTED` (close hook exists; no forced deadline/process handlers) |
| Health checks | `PARTIALLY IMPLEMENTED` (liveness only; DB ping in dashboard/monitoring) |
| Background job reliability | `MISSING` (no queue/worker/scheduler) |
| Retry strategy | `MISSING` |
| Idempotency | `PARTIALLY IMPLEMENTED` (mobile only; no Admin; no TTL) |
| Backup and recovery | `IMPLEMENTED BUT DEFECTIVE` (record-only; false `VERIFIED`; no restore) |

## 11. Release Decision

Reliability is **not approved for production**. `AB-PERF-01` must be corrected immediately so the platform never reports a verified backup that does not exist. `AB-PERF-02` through `AB-PERF-05` are required before scaling the Admin Console or enabling campaigns/analytics on production data. Load-test evidence is currently absent.



