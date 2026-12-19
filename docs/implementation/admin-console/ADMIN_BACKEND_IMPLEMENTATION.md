# PukurBondhu Admin Console — Phase 12B Backend Implementation

**Phase:** 12B (Production Backend, Admin API and Platform Security)  
**Date:** 2026-12-18 · **Status:** Backend APIs implemented and verified. Phase 12C wired the Overview dashboard to these live APIs (see `ADMIN_DASHBOARD_INTEGRATION_REPORT.md`); the remaining admin modules are Phase 12D.

> **AB-04 update (2026-12-19):** Admin authorization now uses granular `platform.*` permissions. The shared catalog has since been expanded by AB-06 and AB-10 to 51 permissions. `admin/subscriptions` exposes 4 routes (list, detail, events, update), and `admin/support` uses granular ticket permissions. See `ADMIN_API_CONTRACT.md` and `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md`.

> **AB-06 update (2026-12-19):** `admin/users` now exposes 9 routes (list, deletion-requests list, deletion decision, detail, verification, sessions list, session revoke, activity, status update) and `admin/farms` exposes 11 routes (list, detail, members, verification, status, activity, support-grant list/request/approve/revoke, support-inspect). New routes enforce granular permissions, masked/field-filtered responses, append-only verification, transactional account deletion, and recent step-up for privileged mutations. See `AB-06_USER_AND_FARM_MANAGEMENT_REPORT.md`.

> **AB-10 update (2026-12-19):** `admin/staff` now exposes 9 routes (list, detail, permissions catalog, roles, security-events feed, create, role update, status update, role-permission update) with actor-ceiling, self-change, `SUPER_ADMIN`, and last-active-`SUPER_ADMIN` protections, plus transactional session revocation and audit. `admin/audit-logs` adds correlation filters and read-time redaction. See `AB-10_STAFF_GOVERNANCE_AND_AUDIT_REPORT.md`.

> **AB-08 update (2026-12-19):** `admin/content` now exposes 23 routes with governed species/announcement lifecycles, optimistic versioning, immutable revision history, validated campaign audiences, explicit audience preview/hash, idempotent no-cap dispatch, and a durable notification-delivery ledger. FCM remains honestly `NOT_CONFIGURED` because no verified send client or device-token registry exists. See `AB-08_CONTENT_GOVERNANCE_REPORT.md`.

## 1. Scope Completed

The Node.js + Express 5 + TypeScript + Prisma 7 + PostgreSQL backend now implements the complete PukurBondhu ecosystem API inside a layered Modular Monolith (`backend/src/`), with strict separation between mobile endpoints (`/api/v1/*`) and administrative endpoints (`/api/v1/admin/*`).

All 12 admin modules follow the standard `routes → controllers → services → repositories` layering with `validations/`, `dto/` and `mappers/` where the module has request input or entity serialization:

| Module | Mount path | Layers present | Endpoints |
|---|---|---|---|
| `admin/auth` | `/api/v1/admin/auth` | C/S/R/V/D/M | 10 (login, MFA enroll/verify, me, sessions list/revoke-all/revoke-one, logout, step-up, password change) |
| `admin/dashboard` | `/api/v1/admin/dashboard` | C/S/R/V/D/M | 6 (overview, user-analytics, farm-analytics, subscription-analytics, system-health, recent-activities) |
| `admin/users` | `/api/v1/admin/users` | C/S/R/V/D/M | 9 (list/search, deletion-requests list, deletion decision, detail, verification, sessions list/revoke, activity, status update) |
| `admin/farms` | `/api/v1/admin/farms` | C/S/R/V/D/M | 11 (list, detail, members, verification, status, activity, support-access grants, reason-gated support-inspect) |
| `admin/subscriptions` | `/api/v1/admin/subscriptions` | C/S/R/V/D/M | 2 (list, update by farm) |
| `admin/content` | `/api/v1/admin/content` | C/S/R/V/D/M | 23 (species/announcement lifecycle and revisions, campaign preview/detail/deliveries/dispatch/retry-push) |
| `admin/support` | `/api/v1/admin/support` | C/S/R/V/D/M | 5 (tickets list/create/detail/update, message reply) |
| `admin/monitoring` | `/api/v1/admin/monitoring` | C/S/R/V/D | 1 (overview) |
| `admin/configuration` | `/api/v1/admin/configuration` | C/S/R/V/D/M | 4 (flags GET/PUT, settings GET/PUT) |
| `admin/staff` | `/api/v1/admin/staff` | C/S/R/V/D/M | 9 (list, detail, permissions catalog, roles, security events, create, role update, status update, role-permission update) |
| `admin/audit-logs` | `/api/v1/admin/audit-logs` | C/S/R/V/D/M | 1 (read/search only — append-only) |
| `admin/backup` | `/api/v1/admin/backup` | C/S/R/D/M | 3 (status, history, trigger) |

## 2. Final Refactor Completed in Phase 12B

The six remaining monolithic admin route files (`dashboard`, `support`, `content`, `monitoring`, `configuration`, `backup`) were decomposed into the standard layers without changing endpoint paths, HTTP verbs, guards, status codes or response field names (see `docs/architecture/API_COMPATIBILITY_REPORT.md`).

Result: **34/34 modules** (22 core + 12 admin) have routes, controllers, services and repositories; every route file is ≤ 1.5 KB and contains no Prisma/Zod/audit logic. Enforced by `backend/tests/06-architecture-boundaries.test.ts`.

## 3. Admin Authentication Model

- Separate signing secret (`ADMIN_JWT_SECRET`) and JWT audience (`pukurbondhu-admin`); mobile tokens are rejected with 401.
- Password verification uses `scrypt`; 5 failures lock the account for 15 minutes (`ADMIN_LOCKED`).
- Every administrative role (`SUPER_ADMIN`, `OPERATIONS_ADMIN`, `SUPPORT_AGENT`, `CONTENT_MANAGER`, `FINANCE_ADMIN`) requires TOTP MFA; login always returns a 5-minute challenge and never an access token.
- MFA enrollment and verification accept only `admin_mfa_challenge` bearer tokens bound to the exact session token hash; verification rotates the hash atomically (single-use challenge), validates active/unrevoked/unexpired session state, and supports single-use recovery codes.
- `requireAdminAuth` re-validates session row (token hash, expiry, revocation), admin status, universal MFA completion, and JWT claims on every request.
- High-risk operations require recent MFA step-up (10-minute window); password change verifies the current password, rejects reuse, and revokes all sessions transactionally. Sessions can be listed, logged out, revoked individually, or revoked in bulk; role changes, suspensions, and failed MFA/step-up thresholds revoke active sessions.

## 4. Response Conventions

- Every response includes `requestId` (echoed from `x-request-id` or generated).
- Pagination responses: `{ <items>, total, page, pageSize, requestId }` for `/admin/users`, `/admin/farms`, `/admin/support/tickets`, `/admin/audit-logs`.
- Errors: `{ code, message, fieldErrors?, requestId }`; validation failures return HTTP 422 `VALIDATION_ERROR`.

## 5. Privacy, Audit & Monitoring Hooks

- All admin write services call `writeAdminAuditLog` (`admin/audit-logs/audit-writer.ts`), which redacts sensitive keys and HMAC-hashes IP addresses.
- Phone numbers are masked in admin DTOs; password hashes, MFA secrets and session token hashes are never returned.
- Dashboards aggregate live PostgreSQL rows (no fabricated demo numbers); empty datasets return `isEmpty: true` and `null` metrics where appropriate.
- Monitoring reads real `ApiRequestMetricLog` rows written by the global request middleware, live DB ping latency, sync queue counts, attachment storage aggregates and backup records; external providers return `NOT_CONFIGURED`.

### 5.1 AB-08 content governance and notification architecture

`admin/content` is split into lifecycle and campaign services behind the `AdminContentService` facade. Controllers handle only HTTP binding; validations enforce schemas; domain modules own lifecycle transitions, audience hashing, and push retry/dead-letter policy.

- `content-lifecycle.service.ts` owns species and announcement create/edit/review/publish/archive operations. Every mutation is transactional, increments an optimistic `version`, writes an immutable `ContentRevision`, and writes an `AdminAuditLog` row in the same transaction.
- `content-campaign.service.ts` owns audience preview, hash binding, idempotent dispatch, delivery listing, retry queueing, and the bounded `processPendingPushDeliveries` processor. Dispatch claims the campaign atomically from `DRAFT`/`SCHEDULED`, creates in-app notifications and per-recipient delivery rows in one transaction, and never truncates audiences at 500 users.
- `push-provider.ts` defines the provider boundary. `FcmPushProvider` always reports `NOT_CONFIGURED`, even when `FCM_SERVICE_ACCOUNT_JSON` contains credential-shaped fields, because this build has no verified FCM send client or device-token registry. No simulated push delivery is performed.
- No background worker or scheduler is deployed in this build. The delivery ledger and idempotent retry policy are durable, but `processPendingPushDeliveries` must be invoked by an operational worker only after a verified provider integration is approved.

## 6. Mobile Backward Compatibility

- No mobile endpoint was changed during Phase 12B.
- Mobile test suite (TypeScript + 13 domain/offline suites) still passes.
- Sync push/pull behavior and tests are unchanged.

## 7. Not In Scope / Next Phase

- Phase 12C connected the Overview dashboard to these live APIs (see `ADMIN_DASHBOARD_INTEGRATION_REPORT.md` and `DASHBOARD_API_VERIFICATION.md`). The other 12 Admin Console pages remain Phase 12A placeholders/support view until Phase 12D.
- External integrations (SMS, FCM, object storage, Sentry, Play Vitals, cloud backup, Play Billing) remain `NOT_CONFIGURED` until credentials are provisioned and verified.
