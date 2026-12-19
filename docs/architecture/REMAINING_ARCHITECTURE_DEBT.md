# PukurBondhu Backend — Remaining Architecture Debt & Phase Boundary

**Status:** Phase 12B and AB-02 stop here. Everything below is explicitly out of scope for the completed backend refactor, Phase 12B, and AB-02 work and must not be reported as done.

## 0. Resolved in AB-02 (Not Debt)

- Bootstrap extracted into `src/bootstrap/{middleware.ts,routes.ts}` with preserved middleware/route order.
- Request correlation moved first, caller `x-request-id` sanitized, and metrics persisted through a `RequestMetricsWriter` adapter.
- Production environment validation strengthened (PostgreSQL `DATABASE_URL`, JWT secrets, MFA key, port bounds, IANA timezone, CORS origins).
- Guards relocated to owning modules; `common/guards/` removed; module graph is acyclic.
- Shared admin audit writer extracted, removing the `admin/audit-logs ↔ admin/auth` cycle; dashboard recent activity now goes through `AuditLogsService`.
- Shared idempotency moved to `database/transactions/`; shared `BD_PHONE_REGEX` moved to `common/validation/patterns.ts`.
- Parser/CORS errors mapped to typed responses (`INVALID_JSON`, `PAYLOAD_TOO_LARGE`, `CORS_ORIGIN_DENIED`).
- Admin password-login finalization made transactional.

## 1. Admin Console Frontend Is Not Yet Wired to the API (Phase 12C/12D)

- `admin/` still uses Phase 12A demo services (`overview-service.ts`, `support-service.ts`, `demo-data-guard.ts`) with hardcoded telemetry and 11 `ModulePlaceholder` routes.
- No admin login/MFA UI, no API client, no middleware-based route protection, no CRUD forms/modals for users, farms, subscriptions, content, support, monitoring, configuration, staff, audit logs, backup, or account-deletion decisions.
- `nav-user.tsx` shows a hardcoded operator; sign-out is disabled preview text.
- **Rule:** do not start dashboard integration until the Phase 12B API contract and security tests are accepted (they now pass).

## 2. Mobile ↔ Backend Integration Is Not Implemented

- `mobile/` has **no HTTP client / fetch transport**; `Env.apiUrl` is defined but unused.
- Sign-in OTP is a local UI simulation; real `/api/v1/auth/*` endpoints are not called.
- The SQLite outbox enqueues **18 entity types**, while `POST /api/v1/sync/push` currently accepts **4** (`POND`, `FEED_LOG`, `EXPENSE`, `WATER_LOG`); `GET /api/v1/sync/pull` returns 5 collections (`ponds`, `cycles`, `feedLogs`, `expenses`, `sales`).
- Mobile contains demo hardcoded IDs (`m-3`, `user-local`, `pond-1`) that must be replaced with session-derived IDs before multi-user cloud use.
- Mobile lacks ESLint config and a `test` script in `package.json`; `node tests/run-tests.mjs` works but `npm run lint` is not set up.

## 3. External Integrations Remain NOT_CONFIGURED

| Capability | Required configuration | Current API behavior |
|---|---|---|
| SMS OTP delivery | `SMS_OTP_PROVIDER_URL`, `SMS_OTP_API_KEY` | `deliveryStatus: "NOT_CONFIGURED"` |
| Object storage (farm photos/attachments) | `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_REGION` | `objectStorageProvider: "NOT_CONFIGURED"` |
| Push notifications (FCM) | `FCM_SERVICE_ACCOUNT_JSON` | campaign `pushStatus: "NOT_CONFIGURED"`; in-app delivery works |
| Crash-free sessions | `SENTRY_DSN` | monitoring `crashFreeSessions.status: "NOT_CONFIGURED"` |
| Android ANR / Play Vitals | `GOOGLE_PLAY_VITALS_CREDENTIALS` | monitoring `androidAnr.status: "NOT_CONFIGURED"` |
| Cloud backup bucket | `CLOUD_BACKUP_BUCKET` | backup status/trigger `NOT_CONFIGURED` (records an honest NOT_CONFIGURED run) |
| Google Play Billing | Play Console + server receipt verification | not implemented; local plan UI is non-billing |

None may be described as complete until credentials are configured and verified end-to-end.

## 4. Operational / Production Hardening Items

- **Rate limiter store:** default in-memory store; multi-instance deployments need a shared store (e.g. Redis) so limits hold across replicas.
- **Trusted proxy / client IP:** no explicit trusted-proxy configuration; `req.ip` semantics depend on deployment topology.
- **Migrations:** forward-only SQL migrations; no down-migrations were implemented.
- **Observability:** JSON console logger + `ApiRequestMetricLog` exist; no external APM/Sentry until configured.
- **Timeouts:** no explicit request timeout or database query timeout policy.
- **Audit atomicity:** post-transaction admin audit writes are not atomic with the business transaction.
- **Analytics aggregation:** dashboard analytics still aggregate in JavaScript rather than SQL.
- **OpenAPI contract:** API documentation is Markdown only; no machine-readable OpenAPI specification.
- **Shared adapter singletons:** `common/audit/admin-audit-writer.ts` and `common/middleware/request-context.ts` import concrete repository singletons (an explicit adapter boundary; no direct Prisma in `common/`). Composition-root injection can be introduced if multiple implementations are needed.
- **Background jobs:** no job runner for scheduled backups, campaign dispatch retries, or asynchronous telemetry aggregation.
- **Backups:** `POST /admin/backup/trigger` records intent/status only; actual encrypted snapshot upload requires cloud bucket integration.
- **Admin content:** "aquaculture reference content" is currently represented by `Species` advisory fields + `Announcement` records; a dedicated reference guide model was not added because it is not required for Phase 12B and would duplicate content ownership.
- **List endpoints:** several operational collections (water logs, mortality, growth, harvests, sales lists, payments lists, feed logs) are available to mobile through `/sync/pull` rather than dedicated GET list endpoints; add them only if a concrete client requirement appears.

## 5. Repository Hygiene

- Git repository has a baseline commit (`2306988 first commit`). AB-02 changes remain uncommitted in the working tree (no commit was created in AB-02).
- Older planning documents (`docs/implementation/NATIVE_APP_STATUS.md`, `IMPLEMENTATION_READINESS.md`, `docs/product-audit/*` dated 2026-12-17) still describe mobile/backend as non-existent and should be treated as historical until refreshed.
- **AB-01 P0:** `backend/.env` is tracked in git. Do not print its contents; rotate affected secrets and remove it from tracking/history in a dedicated security remediation step. Production secrets must be provisioned via environment, never committed.
