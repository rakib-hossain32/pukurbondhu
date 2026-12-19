# PukurBondhu Admin Console - AB-10 Staff Governance and Audit Logging

**Phase:** AB-10 (Admin Staff Governance and Audit Logging)
**Date:** 2026-12-19
**Scope:** `/api/v1/admin/staff/*`, `/api/v1/admin/audit-logs`, admin audit writer, RBAC catalog, transactional audit hardening for high-risk admin mutations
**Status:** Implemented and verified. AB-11 was not started.

## 1. Executive Summary

AB-10 hardens staff governance and the administrative audit ledger inside the existing Express + TypeScript + Prisma modular monolith. No mobile API contract was changed and no destructive database migration was introduced.

- **Staff governance:** staff listing/detail, role and permission catalog, staff creation, role assignment, suspension/restoration, and role-permission governance are implemented with explicit actor privilege ceilings, self-privilege-change denial, `SUPER_ADMIN` protection, and last-active-`SUPER_ADMIN` protection.
- **Step-up and session control:** every staff mutation requires recent step-up authentication; role changes, role-permission changes, and suspensions revoke affected admin sessions in the same transaction as the mutation.
- **Transactional audit:** staff creation, role changes, status changes, role-permission replacement, configuration changes, backup triggers, content mutations, and support-grant lifecycle mutations write their audit row inside the same database transaction as the business mutation. An audit write failure logs `admin_audit_write_failed` and throws `AuditPersistenceError` (`500 AUDIT_WRITE_FAILED`), rolling the business transaction back instead of silently losing the audit event.
- **Redaction:** audit `before`/`after` payloads and reasons are redacted at write time and again at read time (so legacy unredacted rows are also protected). Sensitive keys become `[REDACTED]`, phone fields are masked, and free-text patterns redact e-mail addresses, tokens, secrets, and phone numbers.
- **Audit querying:** the audit log API supports correlation filters (`targetId`, `adminId`, `requestId`, `reason`, `from`, `to`) in addition to the existing filters, with deterministic ordering and bounded pagination.
- **Security event feed:** a bounded, permission-gated security event feed (`platform.staff.security_events.read`) exposes authentication, privilege, support-access, and staff-governance events; detail payloads remain gated by `platform.audit.details.read`.
- **Append-only evaluation:** the existing database triggers block `UPDATE`/`DELETE` on `admin_audit_logs` and `audit_events`, but this is **not** WORM, hash-chained, or tamper-evident against a database administrator. The limitations are documented explicitly in section 7.

## 2. Architecture

```mermaid
flowchart LR
  subgraph HTTP[Express HTTP - /api/v1/admin]
    SR[staff.routes.ts]
    AR[audit-logs.routes.ts]
  end

  subgraph Guards[Auth and Authorization]
    AUTH[requireAdminAuth]
    PERM[requireAdminPermission]
    STEP[requireRecentAdminStepUp]
  end

  subgraph Staff[Staff Governance Module]
    SC[AdminStaffController]
    SS[AdminStaffService]
    SRS[AdminStaffRolesService]
    SES[AdminStaffSecurityEventsService]
    GOV[domain/staff-governance.ts]
    SEC[domain/security-events.ts]
  end

  subgraph Audit[Audit Module]
    AC[AuditLogsController]
    AS[AuditLogsService]
    AW[writeAdminAuditLog]
    AM[audit-logs.mapper.ts]
  end

  subgraph Repos[Data Access]
    STR[AdminStaffRepository]
    SER[AdminStaffSecurityEventsRepository]
    ALR[AuditLogsRepository]
    AAR[AdminAuditRepository]
  end

  SR --> AUTH --> PERM --> STEP --> SC
  AR --> AUTH --> PERM --> AC
  SC --> SS
  SC --> SRS
  SC --> SES
  SS --> GOV
  SRS --> GOV
  SES --> SEC
  SS --> STR
  SRS --> STR
  SES --> SER
  AC --> AS --> ALR
  SS --> AW
  SRS --> AW
  AW --> AAR
  ALR --> AM
  SER --> AM
  STR --> DB[(PostgreSQL / PGlite)]
  SER --> DB
  ALR --> DB
  AAR --> DB
```

The staff module owns staff and role-permission governance. The audit module owns audit persistence and read APIs. Shared audit writing lives in `src/common/audit/admin-audit-writer.ts`; redaction lives in `src/common/security/redact-text.ts` and `src/common/middleware/redact-sensitive.ts`. No business logic is placed in controllers.

## 3. Staff API Contract

All routes are mounted under `/api/v1/admin/staff` and require a valid admin access token (`requireAdminAuth`). Mutations also require recent step-up verification (`requireRecentAdminStepUp`, 10-minute window) and return `403 STEP_UP_REQUIRED` when stale.

| Method and path | Permission | Step-up | Request | Success response | Governance rules |
|---|---|---|---|---|---|
| `GET /staff` | `platform.staff.read` | No | - | `200 { staff: StaffAccountListDto[], requestId }` | Safe projection only; never returns password hashes, MFA secrets, or recovery codes |
| `GET /staff/permissions` | `platform.staff.read` | No | - | `200 { permissions: [{ code, module, description }], requestId }` | Returns the full seeded permission catalog (51 codes) |
| `GET /staff/roles` | `platform.staff.read` | No | - | `200 { roles: [{ code, name, description, requiresMfa, permissions[] }], requestId }` | Permissions sorted; roles ordered by code |
| `GET /staff/security-events` | `platform.staff.security_events.read` | No | Query: `action`, `result`, `adminId` (UUID), `targetType`, `targetId`, `requestId`, `reason`, `from`, `to`, `page`, `pageSize` (1-100) | `200 { events, total, page, pageSize, requestId }` | `action` must be in the security-event allow-list; `beforeJson`/`afterJson` only with `platform.audit.details.read` |
| `GET /staff/:adminId` | `platform.staff.read` | No | Path UUID | `200 { adminAccount: StaffAccountDetailDto, requestId }` | `422` for non-UUID, `404` when not found; includes role permissions and active session count; no credential fields |
| `POST /staff` | `platform.staff.manage` | Yes | `{ email, displayName, password (>=12), roleCode, reason }` | `201 { adminAccount, requestId }` | Actor ceiling; only `SUPER_ADMIN` may create `SUPER_ADMIN`; email normalized; password hashed; audit in same transaction |
| `PATCH /staff/roles/:roleCode/permissions` | `platform.staff.roles.manage` | Yes | `{ permissionCodes[], reason }` | `200 { role, requestId }` | Replaces role permissions; unknown codes `422`; actor ceiling; cannot edit own role; `SUPER_ADMIN` role protected; revokes sessions of role members; audit in same transaction |
| `PATCH /staff/:adminId/role` | `platform.staff.roles.manage` | Yes | `{ roleCode, reason }` | `200 { adminAccount, requestId }` | Self-role change blocked; `SUPER_ADMIN` protection; actor ceiling; last active `SUPER_ADMIN` cannot be demoted (`409`); revokes target sessions; audit in same transaction |
| `PATCH /staff/:adminId/status` | `platform.staff.manage` | Yes | `{ status: ACTIVE\|SUSPENDED, reason }` | `200 { adminAccount, requestId }` | Self-suspension blocked; `SUPER_ADMIN` protection; last active `SUPER_ADMIN` cannot be suspended (`409`); suspension revokes sessions; restoration clears `lockedUntil` and `failedLoginAttempts`; audit in same transaction |

### 3.1 DTOs

- `StaffAccountListDto`: `{ id, email, displayName, status, lastLoginAt, createdAt, role: { code, name, requiresMfa }, mfa: { isEnabled, verifiedAt } | null }`
- `StaffAccountDetailDto`: list fields plus `lockedUntil`, `updatedAt`, `role.permissions: string[]`, `activeSessionCount`
- `AdminRoleSummaryDto`: `{ code, name, description, requiresMfa, permissions: string[] }`
- `AdminPermissionDto`: `{ code, module, description }`
- `StaffSecurityEventDto`: `{ id, adminId, action, targetType, targetId, reason, requestId, ipHash, result, createdAt, admin: { id, displayName, role: { code } } | null }` plus optional `beforeJson`/`afterJson` when the caller holds `platform.audit.details.read`

### 3.2 Error codes

| HTTP | Code | Meaning |
|---:|---|---|
| 403 | `ADMIN_PERMISSION_DENIED` | Caller lacks the route permission (denial is audited as `PERMISSION_ESCALATION_ATTEMPT`) |
| 403 | `STEP_UP_REQUIRED` | Recent step-up authentication is missing or stale |
| 403 | `SELF_PRIVILEGE_CHANGE_FORBIDDEN` | Actor attempted to change their own role or own role permissions |
| 403 | `SELF_SUSPENSION_FORBIDDEN` | Actor attempted to suspend their own account |
| 403 | `SUPER_ADMIN_PROTECTED` | Non-`SUPER_ADMIN` attempted to create/modify a `SUPER_ADMIN` account or assign that role |
| 403 | `SUPER_ADMIN_ROLE_PROTECTED` | Attempt to edit `SUPER_ADMIN` role permissions through the API |
| 403 | `ADMIN_ROLE_PRIVILEGE_CEILING` | Requested role or permission codes exceed the actor's own permissions |
| 409 | `LAST_SUPER_ADMIN_PROTECTED` | Attempt to demote or suspend the last active `SUPER_ADMIN` |
| 409 | `UNIQUE_CONFLICT` | Duplicate staff e-mail or other unique constraint |
| 422 | `VALIDATION_ERROR` | Invalid body/query/path input (includes `fieldErrors`) |
| 404 | `NOT_FOUND` / `REFERENCE_NOT_FOUND` | Staff account or role not found |
| 500 | `AUDIT_WRITE_FAILED` | Audit persistence failed; the business transaction was rolled back |

## 4. Permission Matrix

The seeded RBAC catalog contains **51** unique `platform.*` permissions. AB-10 adds `platform.staff.security_events.read`.

| Role | Seeded permissions |
|---|---:|
| `SUPER_ADMIN` | 51 (all catalog permissions) |
| `OPERATIONS_ADMIN` | 33 |
| `FINANCE_ADMIN` | 15 |
| `SUPPORT_AGENT` | 11 |
| `CONTENT_MANAGER` | 4 |

### 4.1 Staff and audit permissions by role

| Permission | SUPER | OPERATIONS | FINANCE | SUPPORT | CONTENT |
|---|:---:|:---:|:---:|:---:|:---:|
| `platform.staff.read` | Y | - | - | - | - |
| `platform.staff.manage` | Y | - | - | - | - |
| `platform.staff.roles.manage` | Y | - | - | - | - |
| `platform.staff.security_events.read` | Y | - | - | - | - |
| `platform.audit.read` | Y | Y | Y | - | - |
| `platform.audit.details.read` | Y | - | - | - | - |

`FINANCE_ADMIN`, `SUPPORT_AGENT`, and `CONTENT_MANAGER` cannot access staff governance or the security-event feed. `OPERATIONS_ADMIN` can read the general audit log but cannot read `beforeJson`/`afterJson` and does not hold the security-event feed permission by default.

### 4.2 Governance guard order

1. **Authentication:** `requireAdminAuth` validates the admin JWT, session, account status, and MFA completion.
2. **Permission:** `requireAdminPermission` checks the live permission set loaded from PostgreSQL.
3. **Step-up:** `requireRecentAdminStepUp` requires a verification within 10 minutes.
4. **Self-change:** `assertSelfPrivilegeChange` blocks self role changes, self suspension, and editing the actor's own role permissions.
5. **Super-admin protection:** `assertSuperAdminProtection` restricts `SUPER_ADMIN` targets/roles to existing `SUPER_ADMIN` actors.
6. **Actor ceiling:** `assertRoleWithinActorCeiling` / `assertPermissionCodesWithinActorCeiling` require every permission being granted or assigned to be held by the actor.
7. **Last-active-super-admin:** row locks (`SELECT ... FOR UPDATE` on active `SUPER_ADMIN` accounts) and a count check prevent demoting or suspending the final active `SUPER_ADMIN`.
8. **Session invalidation:** role changes, role-permission changes, and suspensions revoke affected sessions in the same transaction.
9. **Audit:** the mutation and its audit row commit or roll back together.

## 5. Staff Lifecycle Behavior

- **Create:** e-mail is trimmed/lower-cased, password is hashed with the existing `hashPassword`, role existence and actor ceiling are verified, and `ADMIN_STAFF_CREATED` is audited with safe `after` metadata (`email`, `displayName`, `roleCode`). The password hash is never written to audit.
- **Role change:** locks active `SUPER_ADMIN` rows, locks the target account, verifies actor ceiling and `SUPER_ADMIN` protection, blocks demotion of the last active `SUPER_ADMIN`, updates the role, revokes the target's active sessions with reason `Role updated; re-authentication required`, and audits `ADMIN_STAFF_ROLE_UPDATED` with before/after role codes.
- **Suspend:** blocks self-suspension, protects `SUPER_ADMIN` and the last active `SUPER_ADMIN`, updates status, revokes active sessions, and audits `ADMIN_STAFF_STATUS_UPDATED`.
- **Restore:** sets status `ACTIVE` and clears `lockedUntil` and `failedLoginAttempts`, allowing a clean re-login (MFA still required).
- **Role permissions:** replaces `AdminRolePermission` rows inside a transaction, revokes sessions for all admins holding the role, and audits `ADMIN_ROLE_PERMISSIONS_UPDATED` with sorted before/after permission-code arrays. Unknown permission codes return `422`; `SUPER_ADMIN` role edits are rejected.

## 6. Audit Architecture

### 6.1 Write pipeline

```text
service / guard
  -> writeAdminAuditLog(params, tx?)
       -> redactSensitiveValue(before) / redactSensitiveValue(after)
       -> redactSensitiveText(reason, 500)
       -> hashIpAddress(ip)  (HMAC-SHA-256, 32-char prefix; raw IP never stored)
       -> adminAuditRepository.createEntry(data, tx ?? prisma)
            on failure:
              logger.error("admin_audit_write_failed", safe metadata)
              throw new AuditPersistenceError()  -> 500 AUDIT_WRITE_FAILED
```

`writeAdminAuditLog` accepts an optional Prisma transaction client. When called inside a transaction, the audit row is part of the same atomic unit: if the audit insert fails, the business mutation is rolled back.

### 6.2 Transactional audit coverage

Audit writes now share the business transaction for:

- Staff creation, role changes, status changes, and role-permission replacement
- Feature flag and app configuration updates
- Backup trigger record creation
- Content species/announcement/campaign mutations (including the concurrent content-governance workstream)
- Support-grant request, approval, and revocation
- User/farm verification, status, suspension, deletion, and session revocation (existing transactions)
- Platform billing plan, invoice, payment, refund, and provider-event mutations (existing transactions)

Authentication events (login failure, MFA, step-up, logout, password change) remain standalone audit writes because they are not part of a business mutation. Their audit failure is logged and surfaced as `AUDIT_WRITE_FAILED`.

### 6.3 Redaction

Two layers are applied:

1. **Structural key redaction** (`redactSensitiveObject`): keys matching `password|secret|token|authorization|cookie|otp|recovery|secretEncrypted|passwordHash|refreshToken|accessToken|jwt` become `[REDACTED]`; keys matching `phone|mobile|buyerPhone` are masked (`maskPhoneNumber`). `Date` values are preserved; `bigint` values are stringified; depth is bounded.
2. **Text redaction** (`redactSensitiveText`): e-mail addresses -> `[REDACTED_EMAIL]`; `Bearer ...` and JWT patterns -> `[REDACTED_TOKEN]`; `key=value` assignments for token/secret/password/api-key/authorization -> `[REDACTED]`; 32+ hex strings -> `[REDACTED_SECRET]`; Bangladeshi and international phone patterns -> `[REDACTED_PHONE]`; length bounded (reason 500 chars, payload strings 2000 chars).

Redaction runs at **write time** and again at **read time** in `audit-logs.mapper.ts` and `staff.mapper.ts`, so legacy unredacted rows are also redacted before leaving the API.

### 6.4 Read API

`GET /api/v1/admin/audit-logs` requires `platform.audit.read` and supports:

| Filter | Behavior |
|---|---|
| `action` | Case-insensitive substring match |
| `targetType` | Exact match |
| `targetId` | Exact match |
| `adminId` | UUID exact match |
| `requestId` | Exact match (request correlation) |
| `reason` | Case-insensitive substring match |
| `result` | `SUCCESS` \| `DENIED` \| `FAILURE` |
| `from` / `to` | ISO-8601 datetime range; `from <= to` enforced (`422` otherwise) |
| `page` / `pageSize` | Bounded pagination (`pageSize` 1-100, default 25) |

Ordering is deterministic: `createdAt DESC, id DESC`. Response: `{ logs, total, page, pageSize, requestId }`. `beforeJson`/`afterJson` are included only when the caller holds `platform.audit.details.read`.

### 6.5 Security event feed

`GET /api/v1/admin/staff/security-events` requires `platform.staff.security_events.read` and searches `admin_audit_logs` restricted to the allow-list in `domain/security-events.ts`:

`ADMIN_LOGIN_FAILED`, `ADMIN_LOGIN_LOCKED`, `ADMIN_MFA_ENROLL_STARTED`, `ADMIN_MFA_FAILED`, `ADMIN_MFA_VERIFIED`, `ADMIN_STEP_UP_FAILED`, `ADMIN_STEP_UP_REQUIRED`, `ADMIN_STEP_UP_VERIFIED`, `ADMIN_PASSWORD_CHANGE_FAILED`, `ADMIN_PASSWORD_CHANGED`, `ADMIN_ALL_SESSIONS_REVOKED`, `ADMIN_SESSION_REVOKED`, `PERMISSION_ESCALATION_ATTEMPT`, `FARM_SUPPORT_INSPECT_DENIED`, `SUPPORT_ACCESS_REQUESTED`, `SUPPORT_ACCESS_APPROVED`, `SUPPORT_ACCESS_REVOKED`, `ADMIN_STAFF_CREATED`, `ADMIN_STAFF_ROLE_UPDATED`, `ADMIN_STAFF_STATUS_UPDATED`, `ADMIN_ROLE_PERMISSIONS_UPDATED`, `USER_SUSPENDED`, `USER_REACTIVATED`, `USER_SESSIONS_REVOKED`.

The `action` query parameter must be one of these values; arbitrary action codes are rejected with `422`. Detail payloads are gated by `platform.audit.details.read`.

## 7. Append-Only and Tamper-Evident Evaluation

**What is actually enforced:**

- Migration `0002` installs `pukurbondhu_prevent_audit_mutation()` and triggers `trg_admin_audit_logs_immutable` and `trg_audit_events_immutable` (`BEFORE UPDATE OR DELETE`). Any `UPDATE`/`DELETE` raises SQLSTATE `42501`, which the API maps to `403 AUDIT_IMMUTABLE`.
- No update/delete endpoints exist for audit logs; the router exposes `GET /` only.
- High-risk mutations write audit rows in the same transaction as the mutation, so a committed mutation cannot silently lack its audit row when the writer is used transactionally.
- `tests/15-ab10-staff-governance-and-audit.test.ts` verifies that direct `UPDATE` and `DELETE` statements against `admin_audit_logs` are rejected.

**What is NOT provided (do not claim otherwise):**

- **Not WORM storage.** The triggers are database objects that a database owner/superuser can disable or drop; there is no object-lock or WORM storage backend.
- **Not tamper-evident.** There is no hash chain, Merkle tree, per-entry signature, or external checkpoint/anchor. A privileged database operator who disables triggers could alter rows without detection by the application.
- **No DB privilege separation.** The application and migration/owner credentials are not proven to be separate least-privilege roles in this environment.
- **No external sink.** There is no append-only external log sink, SIEM forwarder, or offsite immutable archive.
- **No retention/legal-hold automation.** Retention windows and archival are operational procedures, not enforced code.

## 8. Tests and Verification

### 8.1 AB-10 test suite

`backend/tests/15-ab10-staff-governance-and-audit.test.ts` - **8/8 PASS**:

1. Exposes the 51-permission catalog and safe staff detail without credential fields.
2. Suspends and restores staff with transactional session revocation and correlated audit.
3. Blocks self privilege changes and protects the last active `SUPER_ADMIN`.
4. Governs role permissions with ceiling checks, session revocation, and audit.
5. Exposes security events only to authorized readers and omits details without audit detail permission.
6. Redacts audit payloads and reasons at write/read time and supports correlation filters.
7. Rolls back staff mutations when audit persistence fails (`500 AUDIT_WRITE_FAILED`).
8. Keeps the audit ledger append-only at the database level.

### 8.2 Full verification results

| Check | Result |
|---|---|
| `npm run prisma:generate` | PASS |
| `npm run prisma:validate` | PASS |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm run build` | PASS |
| `npm test` | PASS - 26 files / 113 tests (includes the concurrent AB-08 content-governance suite `tests/16`) |
| `git diff --check` | PASS (no whitespace/conflict errors) |

Existing mobile API contracts were not modified; the mobile test suites pass unchanged.

## 9. File Inventory

### 9.1 New AB-10 files

| File | Purpose |
|---|---|
| `backend/src/modules/admin/staff/domain/staff-governance.ts` | Actor ceiling, self-privilege, and `SUPER_ADMIN` protection guards |
| `backend/src/modules/admin/staff/domain/security-events.ts` | Security event action allow-list |
| `backend/src/modules/admin/staff/repositories/staff-security-events.repository.ts` | Bounded/filterable security-event search over `admin_audit_logs` |
| `backend/src/modules/admin/staff/services/staff-roles.service.ts` | Role/permission catalog and transactional role-permission governance |
| `backend/src/modules/admin/staff/services/staff-security-events.service.ts` | Security-event listing with detail gating |
| `backend/tests/15-ab10-staff-governance-and-audit.test.ts` | AB-10 governance, redaction, transactional-audit, and append-only tests |
| `docs/implementation/admin-console/AB-10_STAFF_GOVERNANCE_AND_AUDIT_REPORT.md` | This report |

### 9.2 Modified AB-10 files

| File | Change |
|---|---|
| `backend/src/common/audit/admin-audit-writer.ts` | Recursive redaction, reason redaction/truncation, failure logging, `AuditPersistenceError` |
| `backend/src/common/errors/app-error.ts` | Added `AuditPersistenceError` (`500 AUDIT_WRITE_FAILED`) |
| `backend/src/common/security/redact-text.ts` | `Date` -> ISO string, `bigint` -> string in recursive redaction |
| `backend/src/common/middleware/redact-sensitive.ts` | Preserve `Date`, stringify `bigint` |
| `backend/src/common/validation/validate.ts` | Added `validateOptionalBody` for optional-note lifecycle routes |
| `backend/src/database/seed-rbac.ts` | Added `platform.staff.security_events.read` (51st permission); content seed lifecycle state from concurrent work |
| `backend/src/modules/admin/audit-logs/validations/audit-logs.validation.ts` | Added `targetId`, `adminId`, `requestId`, `reason`, `from`, `to`; `from <= to` check |
| `backend/src/modules/admin/audit-logs/repositories/audit-logs.repository.ts` | Implements new filters and deterministic ordering |
| `backend/src/modules/admin/audit-logs/mappers/audit-logs.mapper.ts` | Read-time redaction of reason and before/after payloads |
| `backend/src/modules/admin/staff/dto/staff.dto.ts` | Added detail, permission, role summary, and security-event DTOs |
| `backend/src/modules/admin/staff/validations/staff.validation.ts` | Added role-code params, role-permission update, and security-event query schemas |
| `backend/src/modules/admin/staff/mappers/staff.mapper.ts` | Detail/permission/role/security-event mappers with read-time redaction |
| `backend/src/modules/admin/staff/repositories/staff.repository.ts` | Detail/session-count queries, permission catalog, transactional writes, row locks, last-super-admin count, role-permission replacement, bulk session revocation |
| `backend/src/modules/admin/staff/services/staff.service.ts` | Transactional audit on create/role/status; self and last-super-admin guards; restoration clears lockout state |
| `backend/src/modules/admin/staff/controllers/staff.controller.ts` | Detail, permission catalog, security events, role-permission update handlers |
| `backend/src/modules/admin/staff/staff.routes.ts` | New routes with permission and step-up guards |
| `backend/src/modules/admin/configuration/{repositories,services}/configuration.*` | Feature flag and app configuration audit moved into the mutation transaction |
| `backend/src/modules/admin/backup/{repositories,services}/backup.*` | Backup trigger record and audit moved into one transaction (still record-only, never `VERIFIED`) |
| `backend/src/modules/admin/content/{repositories,services}/content.*` | Content mutations and audit moved into one transaction (also carries concurrent content-governance work) |
| `backend/src/modules/admin/farms/services/farms.service.ts` | Support-grant request/approve/revoke and audit moved into one transaction |
| `backend/src/modules/admin/support/repositories/support.repository.ts` | Support-grant repository methods accept an optional transaction client |
| `backend/tests/10-ab04-platform-rbac-authorization.test.ts` | Catalog expectation updated from 50 to 51 |
| `backend/tests/01-database-and-immutability.test.ts` | Migration list updated for concurrent `0009` content-governance migration |
| `docs/implementation/admin-console/ADMIN_API_CONTRACT.md` | Staff and audit contract updated |
| `docs/implementation/admin-console/ADMIN_AUDIT_SPECIFICATION.md` | Current audit pipeline, redaction, filters, and limitations |
| `docs/implementation/admin-console/ADMIN_RBAC_VERIFICATION.md` | 51-permission catalog and new permission row |
| `docs/implementation/admin-console/ADMIN_DATABASE_MIGRATIONS.md` | 51-permission count and migration list note |

## 10. Unresolved Issues and Operational Limitations

1. **Audit immutability is trigger-based, not WORM or tamper-evident.** See section 7. A hash chain with periodic signed checkpoints, an external append-only sink, and database privilege separation are not implemented.
2. **Authentication audit writes are standalone.** Login/MFA/step-up/logout events are not inside a business transaction. If the audit store is unavailable, the request fails with `AUDIT_WRITE_FAILED`, but the event is not persisted.
3. **`GET /staff` is unpaginated.** The admin staff population is expected to be small; if it grows, bounded pagination should be added without changing the response contract.
4. **Security event allow-list requires maintenance.** New security-relevant audit actions must be added to `SECURITY_EVENT_ACTIONS` to appear in the security-event feed.
5. **No retention/archival policy.** Audit rows are retained indefinitely; archival, legal hold, and SIEM export are operational/AB-11 concerns.
6. **Concurrent workstreams.** The worktree contains concurrent content-governance (AB-08) changes (`tests/16-ab08-content-governance-notifications.test.ts` and related source). AB-10 verified them only through the shared regression suite; it does not claim ownership of that feature. During final verification, a redaction-ordering change from that workstream was adjusted so `SECRET_ASSIGNMENT_PATTERN` preserves already-redacted `[REDACTED_*]` markers (keeps both the AB-05 analytics test and the newer content tests passing).
7. **No external monitoring of audit write failures.** Failures are logged as `admin_audit_write_failed`; alerting/dashboards on that event are not configured in this phase.

## 11. AB-11 Readiness Assessment

**Ready for AB-11 to build on:**

- Central audit writer with recursive redaction, IP hashing, request correlation, and transactional failure semantics.
- Staff governance primitives (actor ceiling, self-change denial, `SUPER_ADMIN` and last-super-admin protection, row locks, session revocation) reusable by future governance endpoints.
- Permission-gated security event feed and bounded audit search filters.
- 51-permission catalog with deny-by-default role mappings and an AB-10 regression suite.

**Prerequisites / recommended AB-11 work:**

- Define and implement tamper-evidence (hash chain + signed checkpoints) and an external append-only sink before claiming tamper-evident or WORM guarantees.
- Separate database roles for migrations/owner vs. application runtime and revoke trigger-alter privileges from the application role.
- Add alerting on `admin_audit_write_failed`, audit backlog, and repeated denied privilege attempts.
- Define retention, archival, legal-hold, and export (SIEM) policies.
- Consider bounded pagination for staff listing and filtering if the admin population grows.

AB-11 was **not** started.
