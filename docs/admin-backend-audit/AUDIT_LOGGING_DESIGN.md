# PukurBondhu - Audit Logging Design and Audit

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Admin audit data model, write path, immutability, coverage, redaction, retention, and query design
**Mode:** Read-only audit and target design. No audit model, trigger, or service was changed.

## 1. Executive Verdict

The backend has a useful **append-only Admin audit foundation**, but it is **not yet a complete tamper-resistant accountability system**.

Verified strengths:

- `AdminAuditLog` stores actor, action, target type/id, reason, requestId, hashed IP, before/after JSON, result, and timestamp (`backend/prisma/schema.prisma:1119-1137`).
- Migration 0002 installs a PostgreSQL trigger rejecting UPDATE and DELETE on `admin_audit_logs` and `audit_events` with error code `42501` (`backend/prisma/migrations/0002_security_check_constraints_and_immutable_audit/migration.sql:44-71`).
- The Admin API exposes read/search only; update/delete routes are intentionally absent (`audit-logs.routes.ts`).
- `AuditLogsService` hashes IP with HMAC-SHA-256 and redacts sensitive keys before insert (`audit-logs.service.ts:16-45`; `redact-sensitive.ts`).
- `requireAdminPermission` writes `PERMISSION_ESCALATION_ATTEMPT` for denied access (`admin-permission.guard.ts:18-30`).
- Phase 12D checks `API-23` (redaction/phone masking), `API-24` (append-only and direct UPDATE blocked), and `API-25` (support grant/inspect/denial fields) pass.

Verified gaps:

- **P1 non-atomic writes:** most business mutations commit first and call `writeAdminAuditLog` after the transaction. An audit failure can leave a state change without a record while the API returns an error.
- **P1 redaction limits:** redaction is key-name based only; secrets embedded in arbitrary strings are not scrubbed. Unknown-email login writes the email address into `targetId` (`admin-auth.service.ts:57-63`).
- **P1 over-exposure:** `recent-activities` exposes audit `beforeJson`/`afterJson` under `admin.dashboard.read` instead of `admin.audit.read`.
- **P2 immutability limits:** the trigger prevents UPDATE/DELETE but does not prevent INSERT of false records by the application DB role; there is no hash chain, checkpoint, WORM bucket, or external sink.
- **P2 historical accuracy:** the actor relation is joined live (`AdminAccount` -> current display name/role); there is no actor/role snapshot at event time, and `adminId` becomes null with `ON DELETE SET NULL`.
- **P2 query gaps:** no filters for `targetId`, date range, actor, requestId, or farm/tenant; no export endpoint; no retention or partitioning.
- **P2 event coverage gaps:** no events for password reset/change, MFA disable/reset, farm verification/status, subscription billing/refund (not implemented), content review/publish/archive, notification retry, permission-mapping edits, backup restore, or audit export.

## 2. Current Data Model and Write Path

### 2.1 `AdminAuditLog` Fields

| Field | Type | Current behavior | Gap |
|---|---|---|---|
| `id` | UUID | Primary key | No monotonic sequence for chain/order |
| `adminId` | UUID nullable | Actor FK, `ON DELETE SET NULL` | Actor identity lost on account deletion |
| `action` | String | Uppercase event code | No enum/catalogue validation; free string |
| `targetType` | String | Resource category | Free string; no taxonomy version |
| `targetId` | String | Resource identifier | Polymorphic; unknown-email login stores email here |
| `reason` | String | Human reason | Required by type, but no minimum/conditional policy at schema level |
| `requestId` | String | Request correlation ID | Not indexed directly |
| `ipHash` | String | HMAC-SHA-256 of IP, truncated 32 hex | No user agent, source service, or network metadata |
| `beforeJson` / `afterJson` | JSON nullable | Redacted snapshots | Key-name-only redaction; exposed via dashboard; no allowlist/schema version |
| `result` | `SUCCESS` / `DENIED` / `FAILURE` | Outcome | Guard writes success before controller outcome is known |
| `createdAt` | DateTime | Insert timestamp | No partition/retention strategy |

Indexes: `[adminId, createdAt]`, `[action, createdAt]`, `[targetType, targetId]`.

### 2.2 Write Path

`writeAdminAuditLog` (`audit-writer.ts`) -> `AuditLogsService.writeAuditLog` (`audit-logs.service.ts`) -> `redactSensitiveObject` -> `hashIpAddress` -> `AuditLogsRepository.createAuditEntry` -> PostgreSQL `admin_audit_logs`.

The write path does not accept a transaction client. Therefore callers cannot include audit insertion in the same business transaction without changing the API.

### 2.3 Observed Event Catalogue

Static search of `writeAdminAuditLog` found these action codes:

- Authentication/session: `ADMIN_LOGIN_FAILED`, `ADMIN_LOGIN_LOCKED`, `ADMIN_PASSWORD_VERIFIED_MFA_PENDING`, `ADMIN_LOGIN_SUCCESS`, `ADMIN_MFA_ENROLL_STARTED`, `ADMIN_MFA_FAILED`, `ADMIN_MFA_VERIFIED`, `ADMIN_LOGOUT`, `ADMIN_SESSION_REVOKED`.
- Authorization/support: `PERMISSION_ESCALATION_ATTEMPT`, `SUPPORT_ACCESS_GRANTED`, `FARM_SUPPORT_INSPECT`, `FARM_SUPPORT_INSPECT_DENIED`.
- Users: `USER_DELETION_REQUEST_DECISION`, `USER_SUSPENDED`, `USER_REACTIVATED`.
- Staff: `ADMIN_STAFF_CREATED`, `ADMIN_STAFF_ROLE_UPDATED`, `ADMIN_STAFF_STATUS_UPDATED`.
- Subscriptions: `SUBSCRIPTION_UPDATED`.
- Content/notifications: `SPECIES_CATALOG_UPSERTED`, `ANNOUNCEMENT_CREATED`, `CAMPAIGN_CREATED`, `CAMPAIGN_DISPATCHED`.
- Support tickets: `SUPPORT_TICKET_CREATED`, `SUPPORT_TICKET_UPDATED`, `SUPPORT_TICKET_REPLIED`.
- Configuration: `FEATURE_FLAG_UPDATED`, `APP_CONFIG_UPDATED`.
- Backup: `ADMIN_BACKUP_TRIGGERED`.

### 2.4 Guard-Side Success Audit Ordering

`requireSupportFarmAccessGrant` writes `FARM_SUPPORT_INSPECT` with `SUCCESS` before calling `next()` (`admin-support-access.guard.ts:75-82`). If the controller then returns `404` because the farm was not found or fails for another reason, the audit still says success. The audit should represent the authorization decision separately from the final operation outcome, or be written after the operation completes with both decision and result.

## 3. Required Audit Events

The following actions must produce an immutable, queryable audit record. `Current` indicates whether a corresponding event code was observed.

| Domain | Required event | Current status | Minimum reason / detail |
|---|---|---|---|
| Auth | Admin login success | Present (`ADMIN_LOGIN_SUCCESS`) | Method, session ID |
| Auth | Admin login failure / lockout / inactive attempt | Present for failure/lockout; inactive attempt not observed | Normalized non-PII target; no email in `targetId` |
| Auth | MFA enroll started / completed / failed / reset | Started and verified/failed present; completion/reset missing | Method, session, actor; never TOTP secret/recovery code |
| Auth | Logout / session revoke / revoke-all | Present for logout/one session; revoke-all missing | Session ID(s), actor |
| Auth | Password change / reset request / reset complete | Missing | Actor or target hash; no password/token |
| Auth | Permission denial / step-up failure | Permission denial present; step-up missing | Route, required permission, actor |
| Users | Suspend / restore / verify / deletion decision | Suspend, restore, deletion decision present; verify missing | Reason required; status before/after |
| Users | Session revoke / activity access | Session revoke implicit; no audit event observed | User ID, session IDs; no raw tokens |
| Farms | Farm verification / status change | Missing | Evidence reference, before/after |
| Farms | Support grant request / approve / reject / revoke / expire | Only `SUPPORT_ACCESS_GRANTED` present | Requester, approver, target, farm, ticket, expiry, reason |
| Farms | Support inspect allow / deny | Present | Farm, grant, reason; outcome after controller completes |
| Subscriptions | Plan/status/price/end date change | Present (`SUBSCRIPTION_UPDATED`) | Before/after plan/status/price; reason |
| Billing | Payment recorded / reconciled / refund requested/approved/executed | Missing (billing not implemented) | Amount, currency, reference, approver, reason |
| Content | Draft create/update / submit review / approve/reject / publish / unpublish / archive | Only species/announcement/campaign create/upsert present | Version, state before/after, reviewer |
| Notifications | Template create/update/delete / schedule / send / cancel / retry | Campaign create/dispatch only | Audience rule hash, count, schedule, retry count |
| Support | Ticket create/update/assign/priority/status/reply/internal note | Present | Assignee before/after, status/priority, internal-note flag |
| Staff/RBAC | Staff create/status/role / role-permission changes / MFA reset | Staff create/role/status present; permission edits and MFA reset missing | Target, role/permission diff, escalation checks |
| Config | Feature flag / app config change | Present | Key, before/after, rollout bounds |
| Backup | Trigger / verification / restore / retention change | Trigger only | Backup ID, provider, result, restore approver |
| Audit | Audit export/download | Missing | Export ID, filter, approver, row count, watermark |

## 4. Required Audit Record Standard

Target fields (existing fields retained; new fields added only after approval):

| Field | Requirement |
|---|---|
| `eventId` | UUID unique event identifier |
| `occurredAt` | Server UTC timestamp with millisecond precision |
| `actorId` | Stable Admin ID; nullable only for anonymous login failure |
| `actorRoleSnapshot` | Role code and permission snapshot at event time |
| `actorDisplaySnapshot` | Display name/email snapshot or stable reference for historical queries |
| `actorType` | `ADMIN`, `SYSTEM`, `INTEGRATION`, `ANONYMOUS` |
| `action` | Versioned event code from an approved catalogue |
| `targetType` / `targetId` | Stable resource type and ID; never raw PII such as email |
| `farmId` / `tenantId` | Structured tenant/farm reference where applicable |
| `requestId` / `traceId` | Correlation to HTTP request and downstream job |
| `ipHash` | HMAC hash with rotating salt; never raw IP unless policy requires |
| `userAgent` | Optional truncated client metadata for security events |
| `reason` | Required for high-risk actions; validated minimum length |
| `before` / `after` | Redacted, allowlisted diff only; schema versioned |
| `result` | `SUCCESS`, `DENIED`, `FAILURE`; final outcome |
| `errorCode` | Stable failure reason for failed actions |
| `source` | `API`, `WORKER`, `MIGRATION`, `ADMIN_UI` |
| `schemaVersion` | Audit payload schema version |
| `previousHash` / `entryHash` | Tamper-evident hash chain (or external checkpoint reference) |

Never store passwords, password hashes, access/refresh/challenge tokens, TOTP secrets, recovery codes, MFA encryption keys, raw authorization headers, cookies, or unnecessary personal data in audit payloads.

## 5. Redaction and Privacy Design

Current implementation (`backend/src/common/middleware/redact-sensitive.ts`):

- Redacts keys matching `password|secret|token|authorization|cookie|otp|recovery|secretEncrypted|passwordHash|refreshToken|accessToken|jwt`.
- Masks keys matching `phone|mobile|buyerPhone` when the value is a string.
- Truncates nested objects beyond depth 6.

Required improvements:

1. Use **allowlisted DTO diffs** for each action rather than dumping arbitrary objects.
2. Scrub known secret/token patterns inside string values (for example `Bearer ...`, JWT triplets, `sk_...`, `postgres://...`, `password=...`).
3. Never place email/phone/name in `targetId`; use UUID or a salted lookup hash.
4. Store `before`/`after` as field-level diffs with an explicit schema version.
5. Redact audit payloads on read based on caller permissions, not only on write.
6. Do not return audit `beforeJson`/`afterJson` from `recent-activities` or to roles without `platform.audit.read` plus domain scope.

## 6. Immutability and Tamper Evidence

### 6.1 Current Controls

- PostgreSQL `BEFORE UPDATE OR DELETE` trigger raises `42501` for `admin_audit_logs` and `audit_events`.
- API exposes no update/delete routes.
- `AuditLogsRepository` only creates and searches.

### 6.2 Remaining Risks

- Application DB role can insert arbitrary audit rows; an attacker with DB credentials can forge events.
- No hash chain or signed checkpoint makes deletions/insertions detectable.
- No separation of duties between application DB role and audit writer role.
- No WORM/object-lock export or SIEM forwarding.
- No backup/restore procedure for audit integrity verification.

### 6.3 Target Controls

- Restrict DB privileges: application role can `INSERT`/`SELECT` audit rows but cannot `UPDATE`/`DELETE`/`TRUNCATE`; DDL owned by migration role.
- Add `previousHash`/`entryHash` chain with periodic signed checkpoints; verify chain in a scheduled job and on export.
- Stream high-risk events to an append-only external sink/WORM bucket or SIEM with retention lock.
- Use a transactional outbox or same-transaction audit insert for high-risk state changes so business state and audit commit atomically.
- For reads/exports, log `AUDIT_EXPORTED` with filter, row count, actor, approver, and watermark.

## 7. Retention, Partitioning, and Querying

### 7.1 Current Gaps

- `GET /api/v1/admin/audit-logs/` supports only `action` contains, `targetType` exact, `result`, `page`, `pageSize` max 100.
- No filters for `targetId`, actor, date range, requestId, farmId/tenant, or free-text reason.
- No export endpoint, cursor pagination, retention job, archive, or monthly partition.
- `admin_audit_logs` and `audit_events` have no `expiresAt` or retention class.

### 7.2 Recommended Retention Classes

Retention periods must be ratified by product/legal/finance policy; this audit does not claim compliance.

| Class | Examples | Recommended direction |
|---|---|---|
| Security/auth | login, lockout, MFA, session, permission denial | Long-lived (typically 2+ years) with tamper evidence |
| Privileged Admin actions | staff/RBAC, config, grants, deletions, backup | Long-lived, exportable, immutable |
| Financial/billing | subscription changes, payments, refunds | Finance-policy retention (often 7 years) |
| Support/content | ticket changes, publish/review | Business-policy retention, scoped access |
| Operational telemetry | request metrics, health samples | Short-lived (for example 30-90 days) with aggregation |

### 7.3 Query and Index Requirements

- Add composite indexes for `(createdAt)`, `(targetType, targetId, createdAt)`, `(adminId, createdAt)`, `(action, createdAt)`, `(requestId)`, and optional `(farmId, createdAt)`.
- Support cursor pagination and bounded date ranges (maximum span).
- Enforce field-level authorization on before/after and PII.
- Partition or archive by time; never delete active retention classes without an approved policy.

## 8. Findings

| ID | Priority | Finding | Evidence | Required action |
|---|---|---|---|---|
| `AB-AUD-01` | P1 | Audit writes are outside business transactions | `audit-writer.ts`; `users.service.ts:83-97`; `farms.service.ts:59-76`; other services | Add transactional outbox or transaction-aware audit writer for high-risk mutations |
| `AB-AUD-02` | P1 | Dashboard exposes audit before/after without audit permission | `dashboard.routes.ts:10-35`; `recent-activities`; `RBAC-POLICY-04` | Require audit permission + field scoping; omit payloads from dashboard |
| `AB-AUD-03` | P1 | Key-name-only redaction can leak embedded secrets | `redact-sensitive.ts`; `audit-logs.service.ts` | Use allowlisted DTO diffs and value-pattern scrubbing |
| `AB-AUD-04` | P1 | Unknown-email login stores email in `targetId` | `admin-auth.service.ts:57-63` | Store non-PII target or salted hash; separate security event |
| `AB-AUD-05` | P2 | Append-only trigger is not tamper-evident/WORM | `0002_...migration.sql:44-71` | Hash chain/checkpoints, external immutable sink, restricted DB roles |
| `AB-AUD-06` | P2 | Actor role/name not snapshotted; `adminId` becomes null on delete | `schema.prisma:1119-1137`; mapper joins live admin | Persist actor snapshots and stable reference |
| `AB-AUD-07` | P2 | No structured tenant/farm or targetId/date query filters | `audit-logs.validation.ts`; repository | Add structured fields, indexes, and bounded filters |
| `AB-AUD-08` | P2 | Missing audit events for required lifecycle actions | Event catalogue section 2.3 | Add event codes and emit after successful/failed action |
| `AB-AUD-09` | P2 | Guard writes success before controller outcome | `admin-support-access.guard.ts:75-82` | Record authorization decision and final operation outcome separately or after handler |
| `AB-AUD-10` | P2 | No retention, partitioning, archive, or export | Schema and audit route | Add retention classes/jobs, partitioning, export with audit and watermark |
| `AB-AUD-11` | P2 | No userAgent/source/errorCode/schemaVersion/hash fields | `AdminAuditLog` schema | Extend schema after approval and version payloads |
| `AB-AUD-12` | P2 | Audit query lacks targetId, actor, requestId, date range, and cursor pagination | `audit-logs.validation.ts` | Add filters and cursor pagination with max span |

## 9. Requirement Classification

| Requirement | Classification | Evidence / gap |
|---|---|---|
| Identify actor | `PARTIALLY IMPLEMENTED` | `adminId` stored, but no snapshot and `SetNull` on account deletion |
| Identify action | `IMPLEMENTED AND VERIFIED` | `action` stored for observed events; catalogue validation missing |
| Identify target resource | `PARTIALLY IMPLEMENTED` | `targetType`/`targetId` stored; free-form, no tenant/farm structured field |
| Timestamp | `IMPLEMENTED AND VERIFIED` | `createdAt` server timestamp |
| Request ID | `IMPLEMENTED AND VERIFIED` | `requestId` stored |
| Relevant before/after values where safe | `PARTIALLY IMPLEMENTED` | JSON snapshots exist; key-only redaction and over-exposure |
| Reason where required | `PARTIALLY IMPLEMENTED` | Stored, but no conditional minimum/required policy in model |
| Never store passwords/tokens/sensitive PII | `IMPLEMENTED BUT DEFECTIVE` | Key-name redaction exists; email in `targetId` and string-embedded secrets remain |
| Immutable/tamper-resistant records | `PARTIALLY IMPLEMENTED` | UPDATE/DELETE trigger present; no hash chain/WORM/role separation |
| Required event coverage | `PARTIALLY IMPLEMENTED` | Many core events present; password, verification, publish, refund, restore, permission edits missing |
| Query and export | `PARTIALLY IMPLEMENTED` | Basic read/search only; missing key filters/export |
| Retention and archival | `MISSING` | No retention policy/job/partitioning |

## 10. Release Decision

Audit logging is **not sufficient for production accountability** until `AB-AUD-01` through `AB-AUD-04` are resolved and the missing high-risk event coverage is implemented. The current append-only trigger is valuable and should be retained, not replaced.



