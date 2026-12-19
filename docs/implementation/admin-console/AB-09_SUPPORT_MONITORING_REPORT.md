# PukurBondhu Admin Console - AB-09 Support Operations and System Monitoring APIs

**Phase:** AB-09 (Support Operations and System Monitoring APIs)
**Date:** 2026-12-19
**Scope:** `/api/v1/admin/support/*`, `/api/v1/admin/monitoring/overview`, `/api/v1/admin/backup/*`, `/api/v1/health*`, support grant enforcement, operational monitoring
**Status:** Implemented and verified. AB-10 was not started.

## 1. Executive Summary

AB-09 hardens the existing support and monitoring modules without replacing the Express modular monolith or changing mobile API contracts.

- Support tickets now use collision-safe server-generated identifiers (`TCK-YYYYMMDD-XXXXXXXX`) with unique-conflict retry, validate referenced users/farms and assignees, enforce an explicit status-transition policy, reject messages on terminal tickets, and automatically revoke ticket-bound support grants when a ticket becomes `RESOLVED` or `CLOSED`.
- Support farm inspection remains reason-gated and now requires an approved, unexpired, unrevoked grant bound to an active ticket for the same farm. Cross-farm and stale-grant inspections are denied and audited.
- Monitoring reports only real database-backed signals or explicitly marked configuration presence. Database failure returns a bounded `DEGRADED` response with `databaseHealth.status: "DOWN"`; individual query failures degrade only the affected component.
- Background jobs, queues, provider health, and mobile crash/ANR telemetry are not fabricated. The API explicitly reports `backgroundJobs.status: "NOT_CONFIGURED"`, integration health as `CONFIGURATION_ONLY`, and `null` for uncollected provider values.
- Backup status requires verifiable evidence before reporting `VERIFIED`. The trigger is explicitly record-only and can never claim a cloud backup succeeded.
- Liveness and readiness semantics were separated while preserving the existing `GET /api/v1/health` response contract.

## 2. Architecture and Dependency Boundaries

```mermaid
flowchart LR
  subgraph HTTP[Express HTTP]
    H[Health probes]
    A[Admin auth + RBAC]
    S[Support routes]
    M[Monitoring routes]
    B[Backup routes]
  end

  H --> HS[HealthService]
  S --> SG[requireSupportFarmAccessGrant]
  SG --> SS[AdminSupportService]
  M --> MS[AdminMonitoringService]
  B --> BS[AdminBackupService]

  HS --> HR[HealthRepository]
  SS --> SR[AdminSupportRepository]
  MS --> MR[AdminMonitoringRepository]
  BS --> BR[AdminBackupRepository]

  HS --> DBR[DatabaseHealthRepository]
  HR --> DBR
  MR --> DBR
  MR --> RMR[ApiRequestMetricReadRepository]

  BS --> BE[backup-evidence domain]
  MS --> BE
  MS --> RT[redactSensitiveText]
  SS --> AUD[writeAdminAuditLog]
  BS --> AUD

  SR --> DB[(PostgreSQL / Prisma)]
  MR --> DB
  BR --> DB
  DBR --> DB
  RMR --> DB
  AUD --> DB
```

Module responsibilities:

| Module | Responsibility | Boundary notes |
|---|---|---|
| `modules/health` | Legacy health, liveness, and database readiness probes | No admin auth; registered before the general API rate limiter; only readiness touches the database |
| `modules/admin/support` | Ticket workflows, assignment, replies, status policy, support-grant enforcement | Controllers are thin; validation and DTO mapping remain local; repository owns transactional writes |
| `modules/admin/monitoring` | Bounded operational metrics and degraded-state reporting | Reads only; no writes; uses database-side aggregates and bounded result limits |
| `modules/admin/backup` | Backup status, history, and record-only trigger | Uses shared `backup-evidence` policy; never reports `VERIFIED` without evidence |
| `modules/admin/farms` | Support grant request/approval/revocation and farm inspection | Reuses the support repository for grant reads/writes; redacts sync error messages in inspection output |
| `common/domain/backup-evidence` | Pure backup evidence evaluation | Shared by backup, monitoring, and dashboard system-health |
| `database/repositories/database-health` | `SELECT 1` connectivity probe with timeout | Shared by readiness and monitoring |
| `database/repositories/request-metrics-read` | Bounded API request metric aggregation | Existing AB-05 read repository; uses PostgreSQL aggregates |

Architecture tests (`tests/06-architecture-boundaries.test.ts`) verify that each module has routes, controllers, services, and repositories, that mobile/admin domains do not import each other improperly, and that module dependencies remain acyclic.

## 3. Support Operations

### 3.1 Existing models inspected

| Model | Finding | AB-09 decision |
|---|---|---|
| `SupportTicket` | Has unique `ticketNumber`, optional user/farm/assignee, priority, status, SLA, CSAT, first-reply/resolution timestamps | Reused without schema change; added status-transition policy and transactional mutation paths |
| `SupportTicketMessage` | Supports farmer/admin messages and `isInternalNote` | Reused; replies and internal notes now participate in active-ticket and audit checks |
| `SupportAccessGrant` | AB-04 lifecycle `PENDING -> APPROVED -> REVOKED`, requester/approver/revoker separation, expiry, ticket binding | Reused; ticket terminal transitions now revoke ticket-bound grants in the same transaction |
| `AdminAuditLog` | Append-only admin audit ledger | Reused for ticket, assignment, reply, grant, and inspection events |
| `User` / `Farm` / `FarmMember` | Ownership and membership data | Used to validate ticket user/farm consistency and assignment eligibility |
| `AdminAccount` / `AdminRolePermission` | Active staff and permission assignments | Used to validate active, authorized assignees |

### 3.2 Before to after

| Area | Before | After |
|---|---|---|
| Ticket number | Date/count-style identifier with collision risk | `TCK-YYYYMMDD-XXXXXXXX` from 4 crypto-random bytes; retry up to 5 times on `P2002`; 409 if allocation fails |
| Creation | User/farm existence and relationship checks were incomplete | Rejects missing farm/user, deleted users, and non-owner/non-active-member farm mismatches; creates ticket, initial message, and audit atomically |
| Assignment | Assignee existence was checked inconsistently | Requires active admin account holding `platform.support.tickets.read`; invalid assignee returns 404 or 403 `SUPPORT_TICKET_ASSIGNEE_INVALID` |
| Status changes | Arbitrary enum updates were possible | Explicit transition table; invalid transitions return 409 `SUPPORT_TICKET_INVALID_TRANSITION`; optimistic status check prevents concurrent lost updates |
| Replies | Messages could be added to resolved/closed tickets | Terminal tickets reject messages and internal notes with 409 `SUPPORT_TICKET_NOT_ACTIVE`; first non-internal reply sets `firstRepliedAt` and `IN_PROGRESS` |
| Support grants | Grant lifecycle was independent of ticket state | Moving a ticket to `RESOLVED` or `CLOSED` revokes all `PENDING`/`APPROVED` grants bound to that ticket and audits each revocation |
| Farm inspection | Grant could be checked without ticket/farm consistency | Requires approved, unexpired, unrevoked grant bound to an active ticket for the same farm; checks up to the 10 most recently approved active grants |
| Privacy | Support inspection exposed raw sync failure messages | `syncOperations[].errorMessage` is redacted and truncated before returning |

### 3.3 Ticket creation and identifier allocation

`generateSupportTicketNumber()` produces `TCK-YYYYMMDD-XXXXXXXX`, where the date is UTC and the suffix is 8 uppercase hex characters derived from `crypto.randomBytes(4)`. The suffix is normalized defensively and padded/truncated to 8 characters for deterministic unit testing.

Creation flow:

1. Validate body with Zod (`subject` 4-200, `initialMessage` 1-2000, optional UUID `userId`/`farmId`, channel, priority, category).
2. Resolve referenced farm and user in parallel.
3. Reject missing farm or missing/`DELETED` user with 404.
4. When both are supplied, require the user to be the farm owner or an active accepted member (`status = ACTIVE`, `inviteStatus = ACCEPTED`); otherwise 403 `SUPPORT_TICKET_FARM_MISMATCH`.
5. Generate a ticket number and run the create transaction: insert ticket, insert initial message, write `SUPPORT_TICKET_CREATED` audit.
6. Retry the transaction with a fresh number on `P2002`, up to five attempts; otherwise return 409.

The initial message sender is `FARMER` when `userId` is provided and `ADMIN` otherwise. The ticket starts in `OPEN` with `slaDueAt` set to four hours after creation.

### 3.4 Assignment and validation

`PATCH /support/tickets/:ticketId` requires `platform.support.tickets.assign` when `assignedAdminId` is supplied and `platform.support.tickets.update` for `priority`, `status`, or `csatScore`. `assignedAdminId: null` unassigns the ticket.

An assignee must exist, be `ACTIVE`, and hold `platform.support.tickets.read` through their role. Missing or inactive accounts return 404; active accounts without ticket read permission return 403 `SUPPORT_TICKET_ASSIGNEE_INVALID`.

### 3.5 Status transition policy

The policy lives in `support-policy.ts` and is shared by services, repositories, and the inspection guard. Same-status updates are accepted as no-ops.

| From | Allowed next statuses |
|---|---|
| `OPEN` | `WAITING`, `IN_PROGRESS`, `SNOOZED`, `RESOLVED`, `CLOSED` |
| `WAITING` | `OPEN`, `IN_PROGRESS`, `SNOOZED`, `RESOLVED`, `CLOSED` |
| `IN_PROGRESS` | `OPEN`, `WAITING`, `SNOOZED`, `RESOLVED`, `CLOSED` |
| `SNOOZED` | `OPEN`, `WAITING`, `IN_PROGRESS`, `RESOLVED`, `CLOSED` |
| `RESOLVED` | `OPEN`, `IN_PROGRESS`, `CLOSED` |
| `CLOSED` | `OPEN` |

`resolvedAt` is set on first entry to `RESOLVED` or `CLOSED`, preserved across `RESOLVED -> CLOSED`, and cleared when the ticket reopens to an active status. Updates use `updateMany` with the expected prior status as an optimistic concurrency check; a concurrent change returns 409.

### 3.6 Replies, internal notes, and terminal tickets

`POST /support/tickets/:ticketId/messages` requires `platform.support.tickets.notes` for internal notes and `platform.support.tickets.reply` otherwise. The write is transactional:

- Ticket existence is checked.
- Only active statuses (`OPEN`, `WAITING`, `IN_PROGRESS`, `SNOOZED`) accept messages; `RESOLVED` and `CLOSED` return 409 `SUPPORT_TICKET_NOT_ACTIVE`.
- The repository atomically claims the ticket by updating `updatedAt` only while it remains active, preventing a concurrent close from accepting a late reply.
- The message and `SUPPORT_TICKET_REPLIED` audit row are written in the same transaction.
- The first non-internal reply sets `firstRepliedAt` and moves the ticket to `IN_PROGRESS`. Internal notes do not count as first reply.

### 3.7 Support grant lifecycle and farm inspection

AB-04's grant lifecycle remains authoritative: requests are `PENDING`, independent approval moves them to `APPROVED`, explicit revocation or expiry invalidates them, and self-target/self-approval protections remain in place.

AB-09 integrates that lifecycle with tickets:

- When a ticket transitions to `RESOLVED` or `CLOSED`, the same transaction finds all `PENDING` and `APPROVED` grants with `ticketId = ticket.id` and `revokedAt IS NULL`, updates them to `REVOKED` with `revokedByAdminId`, `revokedAt`, and a ticket-referencing reason, and writes `SUPPORT_ACCESS_REVOKED` per grant.
- Farm inspection still requires `platform.support.inspect`, an `x-support-reason` header of at least 8 characters, and an approved, unexpired, unrevoked ticket-bound grant for the requested farm.
- The guard verifies that the grant's ticket belongs to the same farm and is in an active status. It evaluates up to the 10 most recently approved active grants, so one stale grant does not mask a valid one.
- Cross-farm inspection, missing reason, missing/revoked/expired grant, and invalid ticket binding are denied and audited as `FARM_SUPPORT_INSPECT_DENIED`. Successful inspections are audited as `FARM_SUPPORT_INSPECT` with grant and ticket identifiers.

### 3.8 Authorization and tenant boundaries

| Operation | Required permission(s) | Tenant/scope enforcement |
|---|---|---|
| List/detail tickets | `platform.support.tickets.read` | Ticket list/detail are admin-scoped; detail filters internal notes unless `platform.support.tickets.notes` is also held |
| Create ticket | `platform.support.tickets.create` | Referenced user must be farm owner or active accepted member; deleted users rejected |
| Assign/update ticket | `platform.support.tickets.assign` for assignment; `platform.support.tickets.update` for priority/status/CSAT | Assignee must be active and ticket-authorized; transition policy enforced |
| Reply / internal note | `platform.support.tickets.reply` or `platform.support.tickets.notes` | Active ticket only; notes require the notes permission |
| Inspect farm | `platform.support.inspect` | Approved, unexpired, unrevoked grant bound to an active ticket on the same farm; reason header required |
| Monitoring overview | `platform.monitoring.read` | Not granted to `CONTENT_MANAGER` or `SUPPORT_AGENT`; finance/restricted metrics remain RBAC-protected |

### 3.9 Audit events and support error codes

Support audit actions:

- `SUPPORT_TICKET_CREATED`
- `SUPPORT_TICKET_UPDATED`
- `SUPPORT_TICKET_REPLIED`
- `SUPPORT_ACCESS_REQUESTED`, `SUPPORT_ACCESS_APPROVED`, `SUPPORT_ACCESS_REVOKED` (AB-04 lifecycle, including AB-09 automatic revocation)
- `FARM_SUPPORT_INSPECT`, `FARM_SUPPORT_INSPECT_DENIED`

Support error codes added or enforced:

- `SUPPORT_TICKET_FARM_MISMATCH` (403)
- `SUPPORT_TICKET_ASSIGNEE_INVALID` (403)
- `SUPPORT_TICKET_INVALID_TRANSITION` (409)
- `SUPPORT_TICKET_NOT_ACTIVE` (409)
- `SUPPORT_REASON_REQUIRED` (403)
- `SUPPORT_GRANT_REQUIRED` (403)
- `SUPPORT_GRANT_TICKET_INVALID` (403)

## 4. Monitoring, Health, and Backup Honesty

### 4.1 Signal principles

- Metrics are computed from real persisted rows or explicitly marked as configuration-only/unavailable.
- Database-side SQL aggregates replace full-row loading into JavaScript.
- Rolling windows are clamped to 1-168 hours and use UTC timestamps in the inclusive interval `[generatedAt - hours, generatedAt]`.
- A database connectivity probe runs first with a 2-second timeout. If it fails, the endpoint returns HTTP 200 with `status: "DEGRADED"`, `databaseHealth.status: "DOWN"`, and unavailable sections marked explicitly.
- Independent metric queries run in parallel with `Promise.allSettled`; each failed component is recorded in `degradedComponents` while the remaining metrics remain available.
- No background worker, scheduler, generic queue, external provider probe, or cloud backup executor is claimed to exist.

### 4.2 Metric dictionary

All timestamps are ISO-8601 UTC. `generatedAt` is the UTC upper bound of the rolling window. `windowHours` is clamped to `1..168`; non-numeric or `0` values fall back to 24.

| Metric / field | Definition | Source and calculation | Timezone / window | Status and limitations |
|---|---|---|---|---|
| `status` | Overall monitoring health | `HEALTHY` when `degradedComponents` is empty; `DEGRADED` when any component failed or database probe failed | Current request | Does not probe external providers; reflects only the signals below |
| `generatedAt` | Response generation timestamp and window upper bound | `new Date().toISOString()` captured before probing | UTC | Window lower bound is `generatedAt - windowHours` |
| `degradedComponents` | Names of unavailable/failed metric components | Accumulated when a `Promise.allSettled` query rejects; `database` when the probe fails | Current request | Stable component names: `database`, `apiRequestMetrics`, `syncQueue`, `failedSynchronization`, `storageUsage`, `backupStatus`, `notificationDelivery`, `notificationCampaigns` |
| `apiHealth` | Process-level API liveness snapshot | `status: "UP"`, `uptimeSeconds: floor(process.uptime())`, `nodeEnv` from validated config | Current request | In-process signal only; does not prove downstream health |
| `apiLatency` | Request latency in the window | `api_request_metric_logs`: `COUNT(*)`, `AVG(durationMs)`, `percentile_cont(0.95)` ordered by `durationMs`; avg/p95 rounded to integer milliseconds | `createdAt` in `[since, until]` UTC | `MEASURED` when samples exist; `NO_SAMPLES_IN_WINDOW` when zero; `UNAVAILABLE` on query failure. Only requests recorded by the existing request metric middleware are included |
| `apiErrorRate` | Server error rate in the window | Same source: `COUNT(*) FILTER (statusCode >= 500)`, 4xx count, `errorRatePct = 5xx / total * 100` rounded to 2 decimals | `createdAt` in `[since, until]` UTC | `MEASURED`, `NO_SAMPLES_IN_WINDOW`, or `UNAVAILABLE`; 4xx is reported separately and is not included in the error-rate numerator |
| `databaseHealth` | PostgreSQL connectivity and ping latency | `SELECT 1` through `DatabaseHealthRepository.probe(2000)`; latency measured with `process.hrtime.bigint()`, minimum 1 ms | Current request | `HEALTHY` on success, `DOWN` on timeout/failure; DTO permits `DEGRADED` for future use but the service does not emit it |
| `syncQueue` | Mobile sync operation totals and window counts | `sync_operations`: grouped `COUNT(*)` by status plus `COUNT(*) FILTER (createdAt in window)` for `APPLIED`, `FAILED`, `CONFLICT` | Lifetime totals plus `[since, until]` UTC | Mobile sync history is not a background job queue. Lifetime totals aggregate the table by status; output is bounded but scans grow with history |
| `failedSynchronization` | Latest failed/conflicting sync operations | `sync_operations` where `status IN ('FAILED','CONFLICT')`, newest first, `take: 25`; `errorMessage` passed through `redactSensitiveText` (default max 240 chars) | Latest rows, not window-filtered | Bounded to 25 rows; messages redact phone/email/token/secret patterns and truncate |
| `backupStatus` | Latest backup evidence state | Latest `backup_records` row evaluated by `evaluateBackupEvidence`; provider from row; `lastBackupAt = createdAt`; `verified` and `verificationReasons` computed | Latest row | `VERIFIED`, `UNVERIFIED`, `FAILED`, `NOT_CONFIGURED`, `NO_RUNS_RECORDED`, or `UNKNOWN` on query failure/DB down. Never trusts recorded `VERIFIED` without evidence |
| `storageUsage` | Attachment count and total bytes | `attachments`: `COUNT(id)` and `SUM(sizeBytes)`; BigInt sum converted to Number; object-storage provider status from configuration | Lifetime totals | Bounded output but full-table aggregate. `objectStorageProvider` is configuration presence, not a bucket probe |
| `notificationDelivery.inApp` | In-app notification counts in window | `notifications` where `createdAt` in window: total, `COUNT(*) FILTER (readAt IS NOT NULL)` as read, unread = total - read, read rate rounded to 2 decimals | `createdAt` in `[since, until]` UTC | `readInWindow` means "created in window and has a read timestamp", not "read event occurred in window". `NO_DATA_IN_WINDOW` when both notifications and campaigns are empty; `UNAVAILABLE` on query failure |
| `notificationDelivery.campaigns` | Campaign counts and in-app delivered totals in window | `notification_campaigns` where `createdAt` in window, grouped by `status` and `pushStatus`; `inAppDeliveredTotalInWindow = SUM(inAppDeliveredCount)` | `createdAt` in `[since, until]` UTC | `inAppDeliveredCount` and `pushStatus` are stored operational counters/configuration, not provider receipts |
| `notificationDelivery.pushProvider` | FCM configuration state | `fcmConfigured` from validated environment configuration | Current request | `verification: "CONFIGURATION_ONLY"`; no FCM delivery probe or receipt verification |
| `backgroundJobs` | Background worker/queue health | Hardcoded truthful capability statement | Current request | Always `status: "NOT_CONFIGURED"`, `workerImplemented: false`, `queueImplemented: false`; no worker or generic queue exists in this build |
| `integrationHealth` | External integration configuration presence | Environment configuration checks for SMS OTP, object storage, FCM, Sentry, Play Vitals, and cloud backup | Current request | `verification: "CONFIGURATION_ONLY"`, `probed: false`; presence of env vars is not proof of provider connectivity or credentials validity |
| `systemErrors` | Server errors, failed sync, and conflict sync in window | `api_request_metric_logs` 5xx count and `sync_operations` FAILED/CONFLICT window counts; Sentry configuration presence | `[since, until]` UTC | `MEASURED` only when both API and sync aggregates succeed; otherwise `UNAVAILABLE`. Sentry is configuration-only and no error events are fetched |
| `crashFreeSessions` | Mobile crash-free session metric | Configuration presence for Sentry/Crashlytics | Current request | `value` is always `null`; no crash telemetry ingestion |
| `androidAnr` | Android ANR metric | Configuration presence for Google Play Android Vitals | Current request | `value` is always `null`; no Play Vitals ingestion |

### 4.3 Health probe semantics

| Endpoint | Semantics | Database dependency | Response |
|---|---|---|---|
| `GET /api/v1/health` | Legacy compatibility probe | No | 200 `{ status: "ok", service, timezone, requestId }` |
| `GET /api/v1/health/live` | Process liveness | No | 200 `{ status: "alive", service, timezone, uptimeSeconds, requestId }` |
| `GET /api/v1/health/ready` | Readiness for traffic | Yes, 2-second `SELECT 1` probe | 200 `{ status: "ready", checks: { database: { status: "up", latencyMs } } }` or 503 `{ status: "not_ready", checks: { database: { status: "down", latencyMs: null } } }` |

All three probes are registered before the general API rate limiter. `timezone` comes from validated `APP_TIMEZONE` (default `Asia/Dhaka`) and is informational; database timestamps and monitoring windows remain UTC.

### 4.4 Backup evidence and record-only trigger

`evaluateBackupEvidence` is the single policy used by backup status/history, monitoring overview, and dashboard system-health:

- Recorded `NOT_CONFIGURED` -> computed `NOT_CONFIGURED`, `verified: false`.
- Recorded status other than `VERIFIED`/`NOT_CONFIGURED` (such as `FAILED`) -> computed `FAILED`, `verified: false`.
- Recorded `VERIFIED` is accepted only with: non-placeholder provider (not empty, `NONE`, `UNIMPLEMENTED`, or `RECORD_ONLY`), `sizeBytes > 0`, a 64-character hex `checksumSha256`, and `completedAt`.
- Otherwise a recorded `VERIFIED` row is returned as `UNVERIFIED` with `verificationReasons`; `verified` is always false unless every condition passes.

`POST /backup/trigger` is record-only:

| Condition | Recorded type | Provider | Recorded status | API status | Verified |
|---|---|---|---|---|---|
| `CLOUD_BACKUP_BUCKET` configured | `RECORD_ONLY` | `UNIMPLEMENTED` | `FAILED` | `FAILED` | `false` |
| `CLOUD_BACKUP_BUCKET` absent | `RECORD_ONLY` | `NONE` | `NOT_CONFIGURED` | `NOT_CONFIGURED` | `false` |

The trigger always returns HTTP 200 in this build, writes `ADMIN_BACKUP_TRIGGERED` to the audit ledger, sets `sizeBytes` and `checksumSha256` to `null`, and never fabricates a cloud object or verification. The controller's 201 branch exists only for a hypothetical future `VERIFIED` executor result.

`GET /backup/status` exposes `backupExecution.implemented: false`, `verifiedStatusRequiresEvidence: true`, evidence requirements, and a record-only note. `latestVerifiedBackup` scans at most the 10 most recent recorded `VERIFIED` candidates that satisfy basic DB filters; this is a bounded query and may omit an older valid backup if more than 10 recent candidates are invalid.

### 4.5 Query analysis and indexes

Migration `0008_ab09_support_monitoring_indexes` adds only additive indexes:

| Index | Query supported |
|---|---|
| `support_tickets(status, createdAt)` | Status-filtered ticket lists and terminal transitions |
| `support_tickets(createdAt)` | Newest-first ticket pagination |
| `support_access_grants(ticketId, status)` | Grant lookup/revocation by ticket and status |
| `notifications(createdAt)` | Windowed in-app notification counts |
| `notification_campaigns(createdAt)` | Windowed campaign aggregates |
| `backup_records(createdAt)` | Latest backup lookup and bounded candidate scan |

Existing `api_request_metric_logs(createdAt)` and `sync_operations(status, createdAt)` indexes support the API request and sync aggregates. `tests/14-ab09-monitoring-and-health.test.ts` disables sequential scans and verifies the AB-09 index names appear in PostgreSQL `EXPLAIN` plans for representative bounded queries.

Known query tradeoffs:

- Lifetime sync totals and attachment totals are database-side aggregates with bounded output but scan their tables; if volume grows substantially, rollup tables or partitioning should replace them.
- Failed synchronization and backup verification candidate lists are explicitly bounded (`25` and `10`).
- No metric query loads entire tables into JavaScript.

## 5. API Contracts

Full request/response details are in `ADMIN_API_CONTRACT.md`. Summary:

| Area | Endpoint | Access | Key behavior |
|---|---|---|---|
| Support | `GET /support/tickets` | `platform.support.tickets.read` | Paginated status-filtered list; masked user phone |
| Support | `POST /support/tickets` | `platform.support.tickets.create` | Collision-safe `TCK-YYYYMMDD-XXXXXXXX`; farm/user consistency; atomic initial message + audit |
| Support | `GET /support/tickets/:ticketId` | `platform.support.tickets.read` | Detail; internal notes only with `platform.support.tickets.notes` |
| Support | `PATCH /support/tickets/:ticketId` | `platform.support.tickets.assign` and/or `.update` | Assignee validation; explicit status transitions; terminal status revokes ticket-bound grants |
| Support | `POST /support/tickets/:ticketId/messages` | `.notes` for internal notes, `.reply` otherwise | Active tickets only; first non-internal reply sets `firstRepliedAt` and `IN_PROGRESS` |
| Monitoring | `GET /monitoring/overview?hours=` | `platform.monitoring.read` | Bounded 1-168 hour UTC window; degraded/unavailable semantics; truthful configuration-only integration data |
| Backup | `GET /backup/status` | `platform.backup.read` | Evidence-evaluated latest/verified backup state plus explicit non-implementation notice |
| Backup | `GET /backup/history` | `platform.backup.read` | Latest 50 records with computed `status`, `recordedStatus`, `verified`, `verificationReasons` |
| Backup | `POST /backup/trigger` | `platform.backup.manage` + recent step-up | Record-only `RECORD_ONLY` row; audited; never `VERIFIED` |
| Health | `GET /api/v1/health` | Public | Existing legacy shape preserved |
| Health | `GET /api/v1/health/live` | Public | Process liveness only |
| Health | `GET /api/v1/health/ready` | Public | 200 ready / 503 not ready based on PostgreSQL probe |

## 6. Tests and Verification

### 6.1 AB-09 test coverage

`backend/tests/13-ab09-support-operations.test.ts` (5 tests):

- Collision-resistant ticket numbers, authorization, farm consistency, assignment rules, and concurrent ticket creation (12 parallel requests).
- Status transition enforcement, blocked messages on resolved/closed tickets, `resolvedAt` behavior, and reply/update auditing.
- Ticket close auto-revokes ticket-bound grants; pending/cross-farm/post-close inspection is denied and audited; successful inspection is audited.
- `TCK-YYYYMMDD-XXXXXXXX` format and uniqueness unit test (1,000 generated numbers).
- Explicit support status transition policy unit test.

`backend/tests/14-ab09-monitoring-and-health.test.ts` (7 tests):

- Legacy health, liveness, readiness, and database-unavailable readiness behavior.
- Windowed notification/campaign/sync/system-error aggregation and integration configuration reporting.
- Backup honesty: missing evidence, unverified recorded `VERIFIED`, record-only trigger, configured/unconfigured provider, and legitimate evidence.
- Graceful monitoring degradation for database-down and individual query failures.
- PostgreSQL `EXPLAIN` verification of the additive AB-09 indexes.
- Backup evidence unit tests for full evidence and non-verified statuses.

### 6.2 Verification results

| Command | Result |
|---|---|
| `npm run prisma:generate` | Passed |
| `npm run prisma:validate` | Passed (schema valid) |
| `npm run typecheck` | Passed |
| `npm run build` | Passed |
| `npm test` | Passed: **24 test files, 97 tests** (including concurrent AB-06 coverage) |
| AB-09 targeted `vitest run tests/13-ab09-support-operations.test.ts tests/14-ab09-monitoring-and-health.test.ts` | Passed: **2 files, 12 tests** |
| AB-09 scoped `eslint` (support, monitoring, health, backup, backup-evidence, dashboard/farms changes, new tests) | Passed |
| Full `npm run lint` | Passed |
| `git diff --check` | Passed (no whitespace errors; Git reported LF/CRLF conversion warnings only) |

Transient TypeScript/lint errors observed during concurrent AB-06 edits were resolved by the concurrent work; final typecheck, build, and full lint passed.

## 7. File Inventory

New AB-09 files:

- `backend/src/common/domain/backup-evidence.ts`
- `backend/src/database/repositories/database-health.repository.ts`
- `backend/src/modules/health/dto/health.dto.ts`
- `backend/src/modules/health/repositories/health.repository.ts`
- `backend/src/modules/health/services/health.service.ts`
- `backend/src/modules/health/controllers/health.controller.ts`
- `backend/src/modules/health/health.routes.ts`
- `backend/src/modules/admin/support/support-policy.ts`
- `backend/src/modules/admin/support/support-ticket-number.ts`
- `backend/prisma/migrations/0008_ab09_support_monitoring_indexes/migration.sql`
- `backend/tests/13-ab09-support-operations.test.ts`
- `backend/tests/14-ab09-monitoring-and-health.test.ts`
- `docs/implementation/admin-console/AB-09_SUPPORT_MONITORING_REPORT.md`

Modified AB-09 files:

- `backend/src/app.ts` (mounts health router before the general rate limiter)
- `backend/src/modules/admin/monitoring/dto/monitoring.dto.ts`
- `backend/src/modules/admin/monitoring/repositories/monitoring.repository.ts`
- `backend/src/modules/admin/monitoring/services/monitoring.service.ts`
- `backend/src/modules/admin/backup/dto/backup.dto.ts`
- `backend/src/modules/admin/backup/mappers/backup.mapper.ts`
- `backend/src/modules/admin/backup/repositories/backup.repository.ts`
- `backend/src/modules/admin/backup/services/backup.service.ts`
- `backend/src/modules/admin/dashboard/services/dashboard.service.ts`
- `backend/src/modules/admin/support/guards/admin-support-access.guard.ts`
- `backend/src/modules/admin/support/repositories/support.repository.ts`
- `backend/src/modules/admin/support/services/support.service.ts`
- `backend/src/modules/admin/farms/services/farms.service.ts`
- `backend/prisma/schema.prisma` (AB-09 additive indexes)
- `backend/tests/01-database-and-immutability.test.ts` (migration list)
- `backend/tests/11-ab05-admin-analytics.test.ts` (backup fixture includes full evidence)
- `backend/tests/manual/phase12d-operations-privacy-audit.ts`
- `backend/tests/manual/phase12d-integration-audit.ts`
- `docs/implementation/admin-console/ADMIN_API_CONTRACT.md`
- `docs/implementation/admin-console/ADMIN_DATABASE_MIGRATIONS.md`

## 8. Operational Limitations

- **No background worker or generic queue:** `backgroundJobs` is explicitly `NOT_CONFIGURED`. `SyncOperation` records are mobile synchronization history, not a worker queue.
- **No external provider probes:** `integrationHealth` reports environment configuration presence only. Sentry, Play Vitals, FCM, SMS OTP, object storage, and cloud backup are not contacted.
- **No crash/ANR ingestion:** `crashFreeSessions.value` and `androidAnr.value` remain `null`.
- **No real cloud backup executor:** `POST /backup/trigger` writes a `RECORD_ONLY` record and never claims cloud backup success. `VERIFIED` requires external evidence meeting all four checks.
- **Push delivery is not receipt-verified:** `pushStatus` and `inAppDeliveredCount` are stored campaign fields; FCM provider status is configuration-only.
- **Notification read metric semantics:** `readInWindow` counts notifications created in the window that currently have `readAt`, not read events that happened during the window.
- **Lifetime aggregates:** sync and attachment lifetime totals are database-side aggregates but can become expensive at very large scale; consider rollups/partitioning later.
- **Bounded candidate scans:** failed sync list is capped at 25; `latestVerifiedBackup` evaluates at most 10 recent recorded `VERIFIED` candidates.
- **Inspection grant scan:** the support guard evaluates up to 10 most recently approved active grants for the admin/farm pair.
- **Database-down monitoring response:** returns HTTP 200 with `status: "DEGRADED"` and unavailable sections; readiness returns HTTP 503. Monitoring UI must honor status fields instead of interpreting zero placeholders as healthy data.

## 9. AB-10 Readiness Assessment

AB-09 is ready to serve as the operational foundation for AB-10, with these conditions:

**Ready foundations**

- Support workflows have explicit policy, transaction boundaries, validation, authorization, audit events, and automated coverage.
- Support grant enforcement is ticket- and farm-consistent and automatically revokes access on terminal ticket states.
- Monitoring has a documented metric dictionary, bounded windows, explicit degraded/unavailable semantics, and truthful treatment of missing infrastructure.
- Health probes separate legacy compatibility, liveness, and database readiness.
- Backup evidence policy is centralized and shared across backup, monitoring, and dashboard responses.
- Additive migration `0008_ab09_support_monitoring_indexes` is validated and does not modify existing data or constraints.
- Full test suite passes with 24 files and 97 tests; TypeScript, Prisma validation, build, and full lint pass.

**Cautions for AB-10**

- Do not treat `backgroundJobs` as a real queue health signal until a worker/queue exists; do not add queue metrics without a verified queue implementation.
- Do not present `integrationHealth` as live provider connectivity; provider probing requires explicit credentials and failure semantics.
- Do not present record-only backup triggers as cloud backups; a real executor must write verifiable evidence before `VERIFIED` can be returned.
- Keep the existing `GET /api/v1/health` contract stable for mobile/operations consumers; use `/health/live` and `/health/ready` for orchestration.

AB-10 was not started.
