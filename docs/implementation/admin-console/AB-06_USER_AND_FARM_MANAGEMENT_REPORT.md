# PukurBondhu Admin Console - AB-06 User and Farm Management APIs

**Phase:** AB-06  
**Date:** 2026-12-19  
**Role:** Senior Backend Engineer - multi-tenant SaaS  
**Scope:** Production-grade Platform Admin APIs for mobile user and farm lifecycle management, verification, session administration, deletion integrity, and audit consistency  
**Status:** Implemented and verified for AB-06 backend scope. AB-07 was not started by this phase.

## 1. Executive Outcome

AB-06 adds the authorized user and farm management APIs required for the Admin Console while preserving the mobile Farm Scope and mobile `FarmRole` authorization model.

Key outcomes:

- **No invented lifecycle states:** User status remains `ACTIVE | SUSPENDED | DELETION_PENDING | DELETED`; Farm status remains `ACTIVE | ARCHIVED`.
- **Append-only verification evidence:** A new `platform_verification_records` ledger stores `VERIFIED`/`REJECTED` decisions with evidence reference, reason, reviewer, and timestamp. The latest record is the effective verification decision; records cannot be updated or deleted.
- **Deny-by-default permissions:** 10 new granular `platform.*` permissions were added to the 40-permission catalog, bringing the seeded catalog to **50 permissions**. Every new route has an explicit `requireAdminPermission(...)` check loaded from PostgreSQL.
- **Privileged mutation protection:** User verification, session revocation, user suspension/restoration, deletion decisions, farm verification, and farm status changes require recent MFA step-up authentication.
- **Deletion transaction integrity:** Executing an account deletion now atomically archives owned farms, cancels active subscriptions with an append-only subscription event, revokes sessions, anonymizes linked memberships by `userId` or original phone, anonymizes historical OTP challenge phones, anonymizes the user row, and writes audit evidence in the same transaction.
- **Terminal state protection:** `DELETED` users cannot be changed back to `ACTIVE`, verified, or have sessions modified. A farm owned by a deleted user cannot be reactivated.
- **Least-privilege response fields:** User and farm detail views omit privileged fields unless the caller holds the corresponding permission; phone numbers are masked and activity detail snapshots require `platform.audit.details.read` plus recursive secret redaction.
- **AB-04 support workflow preserved:** Farm support inspection still requires an approved, unexpired, unrevoked, ticket-bound support grant for the exact administrator and farm.

**AB-06 verdict:** **PASS for AB-06 backend API scope.** Critical deletion-integrity, tenant/object authorization, verification immutability, and audit consistency tests pass.

**Whole Admin Console production status:** **NOT PRODUCTION-READY.** AB-06 resolves the user/farm lifecycle backend findings, but whole-console release still depends on the separate AB-03 deployment prerequisites, remaining Admin UI/BFF integration work, and external provider configuration documented in the existing acceptance reports.

## 2. Scope and Inputs

Primary inputs used for this phase:

- User/Farm API inventory and Phase 12D API/Privacy audit findings.
- `DATABASE_INTEGRITY_REPORT.md` and migration history.
- `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md` and `PLATFORM_RBAC_DESIGN.md`.
- Existing User, Farm, FarmMember, Subscription, SubscriptionEvent, UserSession, OtpChallenge, and AdminAuditLog models.

In scope:

1. Authorized user search, detail, verification, status, session, and activity operations.
2. Authorized farm list, detail, members, verification, status, and activity operations.
3. Account deletion integrity across users, farms, subscriptions, memberships, OTP challenges, sessions, and audit history.
4. Object-level authorization, field-level filtering, transaction boundaries, and append-only audit consistency.
5. Isolated integration tests and documentation of migration and rollout requirements.

Out of scope:

- Mobile Farm Scope and `FarmRole` permission changes.
- Invented user fields, farm statuses, or mobile endpoints.
- AB-07 implementation work.
- Destructive operations against production data.

## 3. Permission and Role Matrix

The shared permission catalog in `backend/src/database/seed-rbac.ts` now contains **50** `platform.*` permissions. AB-06 added the following 10 permissions:

| Permission | Purpose | SUPER | OPERATIONS | FINANCE | SUPPORT | CONTENT |
|---|---|:---:|:---:|:---:|:---:|:---:|
| `platform.users.detail.read` | Authorized masked user detail | Y | Y | - | Y | - |
| `platform.users.verify` | Record append-only user verification | Y | Y | - | - | - |
| `platform.users.sessions.read` | List user sessions without token material | Y | Y | - | - | - |
| `platform.users.sessions.revoke` | Revoke one or all active user sessions | Y | Y | - | - | - |
| `platform.users.activity.read` | Read user lifecycle activity | Y | Y | - | - | - |
| `platform.farms.detail.read` | Authorized field-filtered farm detail | Y | Y | Y | - | - |
| `platform.farms.verify` | Record append-only farm verification | Y | Y | - | - | - |
| `platform.farms.status.manage` | Manage `ACTIVE`/`ARCHIVED` farm status | Y | Y | - | - | - |
| `platform.farms.members.read` | Read masked owner and member details | Y | Y | - | - | - |
| `platform.farms.activity.read` | Read unified farm activity | Y | Y | - | - | - |

Existing permissions retained their meaning:

- `platform.users.read`, `platform.users.suspend`, `platform.users.restore`, `platform.users.deletion.review`
- `platform.farms.read`, `platform.subscriptions.read`
- `platform.support.grant.*` and `platform.support.inspect`
- `platform.audit.read` and `platform.audit.details.read`

Role totals after AB-06: `SUPER_ADMIN` 50, `OPERATIONS_ADMIN` 33, `FINANCE_ADMIN` 15, `SUPPORT_AGENT` 11, `CONTENT_MANAGER` 4.

## 4. Endpoint Contracts

Base path: `/api/v1/admin`. All endpoints require `requireAdminAuth`. Non-UUID path identifiers return `422 VALIDATION_ERROR`; unknown UUID resources return `404`. Client-supplied roles, permissions, status overrides, owner IDs, and unknown body fields are stripped or ignored.

### 4.1 Users (`/users`)

| Method and path | Permission | Input | Success response and behavior |
|---|---|---|---|
| `GET /users` | `platform.users.read` | Query: `q` (display names only), `status` (`ACTIVE\|SUSPENDED\|DELETION_PENDING\|DELETED`), `page`, `pageSize` (1-50, default 20) | 200 `{ users, total, page, pageSize, requestId }`; masked phone only; no phone search field is exposed |
| `GET /users/deletion-requests` | `platform.users.deletion.review` | None | 200 `{ deletionRequests, requestId }`; latest 50 with masked user phone |
| `POST /users/deletion-requests/:requestId/decision` | `platform.users.deletion.review` + recent step-up | `{ decision: APPROVED\|REJECTED\|EXECUTED, reviewNote: 5-400 }` | 200 `{ deletionRequest, requestId }`; transactional row lock; terminal requests return 409; duplicate `APPROVED` returns 409 |
| `GET /users/:userId` | `platform.users.detail.read` | None | 200 `{ user, requestId }`; field-filtered detail described below |
| `POST /users/:userId/verification` | `platform.users.verify` + recent step-up | `{ decision: VERIFIED\|REJECTED, evidenceReference: 3-500, reason: 5-400 }` | 201 `{ verification, requestId }`; append-only record and audit; deleted or `DELETION_PENDING` users return 409 |
| `GET /users/:userId/sessions` | `platform.users.sessions.read` | None | 200 `{ sessions, requestId }`; latest 100 with computed `ACTIVE\|REVOKED\|EXPIRED` status; no token hashes or refresh tokens |
| `POST /users/:userId/sessions/revoke` | `platform.users.sessions.revoke` + recent step-up | `{ sessionId?: UUID, reason: 5-300 }` | 200 `{ revocation: { revokedCount, scope, sessionId }, requestId }`; omitted `sessionId` revokes all active sessions; session ownership is checked against `userId`; deleted users return 409 |
| `GET /users/:userId/activity` | `platform.users.activity.read` | Query: `page`, `pageSize` (1-100, default 25) | 200 `{ activities, total, page, pageSize, requestId }`; includes user-target and linked deletion-request audit rows; `beforeJson`/`afterJson` only with `platform.audit.details.read` |
| `PATCH /users/:userId/status` | `platform.users.suspend` for `SUSPENDED`; `platform.users.restore` for `ACTIVE`; recent step-up | `{ status: ACTIVE\|SUSPENDED, reason: 5-300 }` | 200 `{ user: { id, maskedPhone, displayNameBn, status }, requestId }`; same-status is an idempotent no-op; suspension revokes active sessions; `DELETED` and `DELETION_PENDING` return 409 |

User detail field filtering:

- Always returned: `id`, `maskedPhone`, display names, `locale`, `activeRole`, `status`, `suspendedAt`, `lastActiveAt`, `createdAt`, `updatedAt`, `ownedFarmCount`, `membershipCount`, `activeSessionCount`, and latest `verification`.
- `suspendedReason` only with `platform.users.suspend`.
- `farms` link list only with `platform.farms.read`.
- `latestDeletionRequest` only with `platform.users.deletion.review`.
- Raw `phone`, password hashes, session token hashes, MFA secrets, and recovery codes are never returned.

### 4.2 Farms (`/farms`)

| Method and path | Permission | Input | Success response and behavior |
|---|---|---|---|
| `GET /farms` | `platform.farms.read` | Query: `q` (farm names), `district`, `status` (`ACTIVE\|ARCHIVED`), `page`, `pageSize` (1-50, default 20) | 200 `{ farms, total, page, pageSize, requestId }`; `subscription: { plan, status }` only with `platform.subscriptions.read` |
| `GET /farms/:farmId` | `platform.farms.detail.read` | None | 200 `{ farm, requestId }`; no `coordinates`; `addressBn` and masked `owner` only with `platform.farms.members.read`; `subscription` only with `platform.subscriptions.read` |
| `GET /farms/:farmId/members` | `platform.farms.members.read` | None | 200 `{ farmId, owner, members, requestId }`; masked owner/member phones; `isOwner` computed from `userId === ownerUserId` |
| `POST /farms/:farmId/verification` | `platform.farms.verify` + recent step-up | `{ decision: VERIFIED\|REJECTED, evidenceReference: 3-500, reason: 5-400 }` | 201 `{ verification, requestId }`; append-only record and audit; does not mutate `Farm.status` |
| `PATCH /farms/:farmId/status` | `platform.farms.status.manage` + recent step-up | `{ status: ACTIVE\|ARCHIVED, reason: 5-300 }` | 200 `{ farm: { id, nameBn, nameEn, status, version, updatedAt }, requestId }`; same-status is a no-op; reactivation requires latest verification `VERIFIED` and non-deleted owner; version increments on an actual transition |
| `GET /farms/:farmId/activity` | `platform.farms.activity.read` | Query: `page`, `pageSize` (1-100, default 25) | 200 `{ activities, total, page, pageSize, requestId }`; deterministic newest-first union of `admin_audit_logs` farm targets and `audit_events` by `farmId`; details only with `platform.audit.details.read`; text and nested JSON are redacted |

The AB-04 support access endpoints remain unchanged:

- `GET /farms/:farmId/support-access-grants`
- `POST /farms/:farmId/support-access-grants`
- `POST /farms/:farmId/support-access-grants/:grantId/approve`
- `POST /farms/:farmId/support-access-grants/:grantId/revoke`
- `GET /farms/:farmId/support-inspect` (approved grant, recent step-up, and `x-support-reason` required)

`SUPPORT_AGENT` has no `platform.farms.detail.read` permission, so it cannot bypass the support-grant workflow through the standard farm detail endpoint.

### 4.3 Audit Actions Added or Completed

| Action | Trigger |
|---|---|
| `USER_VERIFICATION_RECORDED` | User verification record created |
| `FARM_VERIFICATION_RECORDED` | Farm verification record created |
| `USER_SUSPENDED` / `USER_REACTIVATED` | User status transition (not written for idempotent no-ops) |
| `USER_SESSIONS_REVOKED` | One or more user sessions revoked (not written when count is zero) |
| `USER_DELETION_REQUEST_DECISION` | APPROVED, REJECTED, or EXECUTED decision recorded once per actual transition |
| `FARM_STATUS_UPDATED` | Farm status transition, including deletion-driven archival |
| `SUBSCRIPTION_CANCELED` | Active subscription cancelled during account deletion execution |

All high-risk mutations write their audit rows inside the same database transaction as the state change.

## 5. Lifecycle Semantics

### 5.1 User account status

```text
ACTIVE
  |-- admin PATCH SUSPENDED (step-up, revoke sessions) --> SUSPENDED
  |-- mobile DELETE /api/v1/account                  --> DELETION_PENDING

SUSPENDED
  |-- admin PATCH ACTIVE (step-up)                    --> ACTIVE

DELETION_PENDING
  |-- deletion request REJECTED                       --> ACTIVE
  |-- deletion request APPROVED                       --> DELETION_PENDING (request APPROVED)
  |-- deletion request EXECUTED                       --> DELETED
  |-- admin PATCH status                              --> 409

APPROVED deletion request
  |-- deletion request EXECUTED                       --> DELETED
  |-- deletion request REJECTED                       --> ACTIVE (when user is pending/suspended)

DELETED
  |-- any status PATCH / verification / session revoke --> 409
```

`DELETED` is terminal. No `DELETED -> ACTIVE` transition exists because no approved recovery process has been defined.

### 5.2 Account deletion request state

```text
PENDING --APPROVED--> APPROVED --EXECUTED--> EXECUTED
   |                     |
   |                     +--REJECTED--> REJECTED
   +--EXECUTED---------------------> EXECUTED
   +--REJECTED---------------------> REJECTED

EXECUTED / REJECTED: terminal (repeat decision returns 409)
```

The existing `PENDING -> EXECUTED` single-step review path is retained for compatibility with the Phase 12D deletion API. Every transition requires `platform.users.deletion.review`, a fresh step-up, a review note, and is individually audited. `APPROVED` cannot be applied twice.

### 5.3 Farm lifecycle and verification

```text
ACTIVE --PATCH ARCHIVED (step-up)----------------------------------> ARCHIVED
ARCHIVED --PATCH ACTIVE (step-up + latest verification VERIFIED
                          + owner not DELETED)----------------------> ACTIVE

Verification records: append-only VERIFIED / REJECTED evidence.
The latest record is effective; recording evidence does not automatically
change Farm.status.
```

Same-status farm updates return 200 without incrementing `version` or writing a duplicate audit row. Unknown statuses such as `DELETED` are rejected with 422.

Farm verification and status mutation transactions lock the target `farms` row with `SELECT ... FOR UPDATE` before reading owner or verification state. Account-deletion execution locks the user, every owned farm row, and the affected subscription rows. This serializes lifecycle transitions with deletion and prevents a concurrent farm reactivation from leaving an active farm attached to a deleted owner.

## 6. Account Deletion Integrity and Retention

`POST /users/deletion-requests/:requestId/decision` executes one PostgreSQL transaction:

1. Locks the `account_deletion_requests` row with `SELECT ... FOR UPDATE` and re-reads it.
2. Locks the target `users` row with `SELECT ... FOR UPDATE` and rejects terminal requests, duplicate approval, missing users, and users already `DELETED`.
3. Atomically updates the decision with an expected-status predicate (`PENDING`/`APPROVED`).
4. On `EXECUTED`:
   - Locks every owned farm row with `SELECT ... FOR UPDATE`, then archives all owned `ACTIVE` farms with `status = ARCHIVED` and `version = version + 1`, and writes a `FARM_STATUS_UPDATED` audit row per archived farm.
   - Locks affected subscription rows with `SELECT ... FOR UPDATE`, then cancels active `TRIALING`/`ACTIVE`/`PAST_DUE` subscriptions for all owned farms with `status = CANCELED` and `autoRenew = false`; writes an append-only `SUBSCRIPTION_CANCELED` event and a `SUBSCRIPTION_CANCELED` admin audit row per subscription.
   - Revokes all active user sessions.
   - Anonymizes every linked `FarmMember` found by `userId` or original phone: phone becomes `deleted:<userId>`, name becomes the deleted-member placeholder, `status = ARCHIVED`, and `inviteStatus = REVOKED`.
   - Anonymizes historical `OtpChallenge.phone` rows for the original phone to `deleted:<userId>`.
   - Anonymizes the `User` row: `status = DELETED`, phone `deleted:<userId>`, deleted-user placeholders for both display names, and cleared suspension fields.
   - Writes one `USER_DELETION_REQUEST_DECISION` audit row containing the counts and affected IDs.
5. On `REJECTED`, restores `DELETION_PENDING`/`SUSPENDED` users to `ACTIVE` and clears suspension fields.
6. On `APPROVED`, revokes any remaining active sessions and records the decision.

Retained and anonymized data:

| Data | Handling on executed deletion |
|---|---|
| `User` | Retained as anonymized `DELETED` row; phone `deleted:<id>`; display names replaced |
| Owned `Farm` records | Retained for operational/audit history; owned farms become `ARCHIVED` |
| `FarmMember` records | Retained as `ARCHIVED`/`REVOKED`; phone and name anonymized |
| `Subscription` records | Retained for financial/audit retention; active subscriptions become `CANCELED` with `autoRenew = false` |
| `SubscriptionEvent` / audit rows | Append-only history retained |
| `UserSession` rows | Retained with `revokedAt` set; no active sessions |
| `OtpChallenge` rows | Phone anonymized to `deleted:<id>` |
| Support tickets/messages | Retained as support history; no raw credentials or authentication secrets are stored |

Shared farms where the deleted user was only a member are not archived and their subscriptions are not cancelled; only the deleted user's membership is anonymized and revoked. This protects other farm members' operational history.

## 7. Database Impact and Migration Plan

### 7.1 Schema changes

`backend/prisma/schema.prisma` adds:

- `PlatformVerificationTarget` enum: `USER`, `FARM`.
- `PlatformVerificationDecision` enum: `VERIFIED`, `REJECTED`.
- `PlatformVerificationRecord` model mapped to `platform_verification_records`, with optional reviewer relation to `AdminAccount` (`onDelete: SetNull`) and indexes on `(targetType, targetId, createdAt)` and `(decision, createdAt)`.
- `verificationRecords` relation on `AdminAccount`.

No columns or enum values were added to `User` or `Farm`, and no new farm status was introduced.

### 7.2 Migration `0007_ab06_user_farm_lifecycle`

`backend/prisma/migrations/0007_ab06_user_farm_lifecycle/migration.sql` performs additive DDL only:

1. Creates `PlatformVerificationTarget` and `PlatformVerificationDecision` enums.
2. Creates `platform_verification_records` with UUID primary key, target, decision, evidence, reason, reviewer FK, and timestamp.
3. Adds CHECK constraints for trimmed evidence length (3-500) and reason length (5-400).
4. Adds target/decision indexes and the reviewer FK.
5. Installs `trg_platform_verification_records_immutable` using the existing `pukurbondhu_prevent_audit_mutation()` function from migration 0002, rejecting UPDATE and DELETE.

There is no backfill and no destructive statement.

### 7.3 Deployment sequence

1. Review and back up the target database according to normal release policy.
2. Run `npm run prisma:validate`.
3. Run `npm run prisma:migrate:deploy` from `backend/` with the production `DATABASE_URL`.
4. Run `npm run db:seed` (or the equivalent RBAC seed job) to upsert the 50 permissions and refresh all role mappings.
5. Deploy the backend build.
6. Smoke-check a read-only user detail, farm detail, and verification endpoint with non-production test records; verify audit rows and deny paths.

No data migration is required for existing users, farms, members, subscriptions, or audit rows. Migration ordering in the shared workspace remains `0006_ab07_billing_domain`, `0007_ab06_user_farm_lifecycle`, `0008_ab09_support_monitoring_indexes`; AB-06 did not reorder or modify sibling migrations.

## 8. Security and Data Privacy Controls

- **Server-side enforcement:** `requireAdminAuth` + explicit `requireAdminPermission` on every route; permissions are loaded from database role mappings and are never accepted from JWT claims, headers, or body fields.
- **Mass-assignment protection:** Zod schemas strip unknown fields; tests send forged `roleCode`, `permissions`, `ownerUserId`, and `status` values and verify they are ignored.
- **Step-up:** recent MFA step-up is required for verification, status changes, session revocation, deletion decisions, farm status changes, and support inspection.
- **Object-level checks:** session revocation first confirms the session belongs to the path `userId`; deletion decisions target only the request's own `userId`; support grants are scoped to `(farmId, grantId, adminId)` and ticket/farm consistency; cross-farm activity is isolated by `farmId`.
- **PII protection:** phone numbers are masked in user, farm owner/member, and deletion-queue DTOs; `phone`, `coordinates`, and credential fields are not returned by the new endpoints.
- **Activity redaction:** activity reasons are passed through `redactSensitiveText`; nested before/after JSON is passed through `redactSensitiveValue` (secret keys redacted, phone keys masked, deeply nested values truncated). Detail payloads are omitted unless `platform.audit.details.read` is held.
- **Append-only evidence:** database trigger rejects UPDATE/DELETE on verification records; verification API has no update/delete route.
- **No secrets in logs or responses:** verification evidence/reason is operator text bounded by validation; no passwords, tokens, OTPs, recovery codes, or MFA secrets are returned or added to audit payloads.

## 9. Test Matrix and Actual Results

### 9.1 AB-06 integration suite

`backend/tests/13-ab06-user-farm-management.test.ts` contains 8 tests:

| Test | Coverage | Result |
|---|---|---|
| Deny-by-default user/farm endpoint matrix | All five roles, allowed 200 vs denied 403 `ADMIN_PERMISSION_DENIED` on new read endpoints | PASS |
| Detail field filtering and phone masking | Permission-dependent `suspendedReason`, `latestDeletionRequest`, `farms`, `owner`, `addressBn`, `subscription`; raw phone never present | PASS |
| User verification | Stale step-up 403, role denial, mass-assignment ignored, append-only trigger UPDATE/DELETE rejection, validation 422, missing 404, non-UUID 422 | PASS |
| Session list/revoke | Ownership check, step-up, single vs all, token invalidation, repeat/IDOR rejection, idempotent no-audit behavior | PASS |
| Suspend/restore | Status transitions, session revocation on suspension, restoration, idempotent repeats, deleted/pending deletion guards, audit count | PASS |
| Full account deletion transaction | Row-lock workflow, approval/repeat execution 409, user anonymization, owned farm archive + version, subscription cancellation + event, membership anonymization by userId and phone, OTP phone anonymization, sessions revoked, audit consistency, activity redaction, deleted-user and deleted-owner guards | PASS |
| Deletion rejection | Restores pending account to `ACTIVE`, clears suspension state, permits login, terminal decision protection | PASS |
| Farm lifecycle and activity | Archive/reactivate gating, latest `VERIFIED` requirement, stale step-up, role denial, mass-assignment ignored, invalid status 422, unified activity ordering/filtering/redaction, cross-farm isolation, no support grant 403 | PASS |

Run:

```powershell
cd backend
npx vitest run tests/13-ab06-user-farm-management.test.ts
```

Actual result: **1 test file passed, 8 tests passed (8/8).**

### 9.2 Full regression, type, lint, and build checks

Run from `backend/`:

```powershell
npm run prisma:generate
npm run prisma:validate
npm run typecheck
npm run lint
npm run build
npm run test
```

Actual results:

| Check | Result |
|---|---|
| Prisma generate / validate | PASS (no schema validation errors) |
| TypeScript typecheck | PASS |
| ESLint | PASS (0 errors, 0 warnings) |
| TypeScript build | PASS |
| Full Vitest suite | PASS: **24 test files, 97 tests** |

The full suite includes existing immutability, admin auth, RBAC, analytics, billing, support, monitoring, and all 8 AB-06 tests.

### 9.3 Manual Phase 12D privacy/documentation regression

The existing `tests/manual/phase12d-operations-privacy-audit.ts` check `PRIV-07` requires the privacy document to retain the exact heading `## Account Deletion Retention Policy` and the strings `Farm operational records`, `Subscription records`, and `deleted:<id>`. The existing section is retained and updated with AB-06 execution semantics.

Run after the documentation update:

```powershell
cd backend
node --import tsx tests/manual/phase12d-run-audit.ts operations --strict
```

Actual result: **26/26 checks passed, 0 failed, 0 critical, 0 high, 0 medium, 0 low** (including `PRIV-07` deletion-retention policy validation).

## 10. File Inventory

### Runtime and schema

- `backend/prisma/schema.prisma` - verification enums/model/relation; no User/Farm field invention.
- `backend/prisma/migrations/0007_ab06_user_farm_lifecycle/migration.sql` - additive verification table, constraints, indexes, reviewer FK, immutable trigger.
- `backend/src/common/security/redact-text.ts` - recursive `redactSensitiveValue` used by user/farm activity mappers.
- `backend/src/database/seed-rbac.ts` - 50-permission catalog and updated role mappings.
- `backend/src/modules/admin/users/validations/users.validation.ts` - detail, verification, session, revocation, activity, deletion/status validation.
- `backend/src/modules/admin/users/dto/users.dto.ts` - explicit response contracts.
- `backend/src/modules/admin/users/mappers/users.mapper.ts` - masked/field-filtered DTO mapping and redaction.
- `backend/src/modules/admin/users/repositories/users.repository.ts` - detail/verification/session/activity queries and transactional deletion helpers.
- `backend/src/modules/admin/users/services/users.service.ts` - lifecycle rules, deletion transaction, session revocation, verification, audit writes.
- `backend/src/modules/admin/users/controllers/users.controller.ts` - UUID-validated handlers.
- `backend/src/modules/admin/users/users.routes.ts` - permission and step-up guarded routes.
- `backend/src/modules/admin/farms/validations/farms.validation.ts` - list status filter, verification, status, activity validation.
- `backend/src/modules/admin/farms/dto/farms.dto.ts` - explicit response contracts.
- `backend/src/modules/admin/farms/mappers/farms.mapper.ts` - owner/member masking, field filtering, unified activity mapping and redaction.
- `backend/src/modules/admin/farms/repositories/farms.repository.ts` - detail/members/verification/status/activity queries and atomic status update.
- `backend/src/modules/admin/farms/services/farms.service.ts` - lifecycle gating, step-up-protected mutations, audit writes, preserved support-grant workflow.
- `backend/src/modules/admin/farms/controllers/farms.controller.ts` - UUID-validated handlers.
- `backend/src/modules/admin/farms/farms.routes.ts` - permission/step-up routes with static support routes before dynamic routes.

### Tests and documentation

- `backend/tests/13-ab06-user-farm-management.test.ts` - new AB-06 integration and negative security suite.
- `backend/tests/10-ab04-platform-rbac-authorization.test.ts` - catalog expectation updated to 50 permissions.
- `docs/implementation/admin-console/AB-06_USER_AND_FARM_MANAGEMENT_REPORT.md` - this report.
- `docs/implementation/admin-console/ADMIN_API_CONTRACT.md` - new user/farm endpoint contracts.
- `docs/implementation/admin-console/ADMIN_DATABASE_MIGRATIONS.md` - migration 0007 details and permission count update.
- `docs/implementation/admin-console/ADMIN_RBAC_VERIFICATION.md` - 50-permission matrix and role totals.
- `docs/implementation/admin-console/ADMIN_PRIVACY_AUDIT.md` - AB-06 deletion/retention update.
- `docs/implementation/admin-console/ADMIN_BACKEND_IMPLEMENTATION.md` - AB-06 endpoint/implementation note.
- `docs/implementation/admin-console/AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md` - post-AB-06 catalog extension note.

## 11. AB-07 Readiness Report

AB-06 did not start, modify, or test AB-07 scope. The following AB-06 interfaces are ready for any separately authorized AB-07 work:

- User/farm detail contracts expose only subscription `{ plan, status }` and only with `platform.subscriptions.read`; no billing prices, payment credentials, or financial history are leaked through AB-06 endpoints.
- Deletion execution uses the existing `Subscription` and append-only `SubscriptionEvent` models and writes `SUBSCRIPTION_CANCELED` evidence in the same transaction; it does not alter billing tables or add AB-07 routes.
- `FINANCE_ADMIN` receives the minimum farm detail fields needed for billing context (`ownerUserId`, operational counts, and subscription status), while owner PII/address requires `platform.farms.members.read` and subscription metadata requires `platform.subscriptions.read`.
- All privileged account and farm mutations remain auditable with actor, reason, request ID, IP hash, and before/after snapshots.

**AB-07 status:** **NOT STARTED BY AB-06.** Any AB-07 billing, pricing, invoice, payment, refund, or reconciliation work must follow a separate approved phase.

## 12. Remaining Risks and Release Blockers

No Critical or High security failure remains within the AB-06 user/farm API scope. The following residual items must be tracked:

1. **Whole-console release remains blocked by out-of-scope work:** Admin operation UI/BFF pages, static support page, external provider configuration, and AB-03 deployment prerequisites remain as documented in `AB-03_ADMIN_AUTHENTICATION_SECURITY_REPORT.md` and the final acceptance report.
2. **Polymorphic verification target:** `platform_verification_records.targetId` intentionally has no FK to `users` or `farms`. The service validates target existence at write time; a hard-delete or data-retention procedure must preserve or clean verification rows explicitly.
3. **Deletion policy decision:** the `PENDING -> EXECUTED` path is intentionally allowed as a single-review decision for compatibility. If organizational policy later requires mandatory independent approval, the transition guard must be tightened and the existing Phase 12D manual audit updated.
4. **Retained operational data:** owned farms, canceled subscriptions, support tickets, and audit history are retained rather than hard-deleted. Legal erasure requests requiring removal of retained records or backups need a separate documented procedure and retention review.
5. **No recovery from `DELETED`:** this is intentional because no approved recovery process exists. A future recovery workflow must be explicitly designed, authorized, and audited rather than reusing the status PATCH endpoint.
6. **No Admin UI wiring in AB-06:** the new endpoints are backend-complete; front-end screens and BFF fetchers are a separate integration phase.

## 13. Final Verification Log

The final pre-handoff verification commands and observed outputs are recorded below as executed in this workspace:

- `npm run prisma:generate` - PASS.
- `npm run prisma:validate` - PASS.
- `npm run typecheck` - PASS.
- `npm run lint` - PASS.
- `npm run build` - PASS.
- `npm run test` - PASS: 24 test files, 97 tests.
- `npx vitest run tests/13-ab06-user-farm-management.test.ts` - PASS: 8/8 tests.
- `node --import tsx tests/manual/phase12d-run-audit.ts operations --strict` - PASS: 26/26 checks (0 failed, 0 critical/high/medium/low).
- `node --import tsx tests/manual/phase12d-run-audit.ts auth --strict` - PASS: 15/15.
- `node --import tsx tests/manual/phase12d-run-audit.ts api --strict` - PASS: 25/25.
- `node --import tsx tests/manual/phase12d-run-audit.ts rbac --strict` - PASS: 172/172.
- `admin/`: `npm run lint` - PASS; `npm run build` - PASS; `npx tsc --noEmit` after build - PASS.

AB-06 stops here. Do not start AB-07 automatically.
