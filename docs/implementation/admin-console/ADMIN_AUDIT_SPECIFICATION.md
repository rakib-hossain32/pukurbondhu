# PukurBondhu Admin Console - Audit Specification (AB-10 current)

**Last updated:** 2026-12-19 (AB-10)
**Source of truth:** `backend/src/common/audit/admin-audit-writer.ts`, `backend/src/modules/admin/audit-logs/**`, `backend/src/modules/admin/staff/**`, `backend/src/common/security/redact-text.ts`

## 1. Data Model (`AdminAuditLog`, table `admin_audit_logs`)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | Primary key |
| `adminId` | UUID? | Null for unknown-email login attempts; FK `admin_accounts` `onDelete: SetNull` |
| `action` | String | Uppercase action code (catalogue below) |
| `targetType` | String | e.g. `support_ticket`, `farm`, `admin_account`, `admin_role`, `feature_flag` |
| `targetId` | String | Target identifier, role code, or permission code |
| `reason` | String | Operator reason; redacted and truncated to 500 chars before insert |
| `requestId` | String | Matches `x-request-id` (sanitized) or generated request ID |
| `ipHash` | String | HMAC-SHA-256 of client IP (`AUDIT_IP_SALT`), truncated to 32 chars; raw IP never stored |
| `beforeJson` / `afterJson` | Json? | Redacted snapshots (structural + text redaction) |
| `result` | `AuditResult` | `SUCCESS` (default), `DENIED`, `FAILURE` |
| `createdAt` | DateTime | Set at insert |

Indexes: `(adminId, createdAt)`, `(action, createdAt)`, `(targetType, targetId)`.

## 2. Write Pipeline

```text
service or guard
  -> writeAdminAuditLog(params, tx?)
       [backend/src/common/audit/admin-audit-writer.ts]
       1. redactSensitiveValue(before) / redactSensitiveValue(after)
       2. redactSensitiveText(reason, 500)
       3. hashIpAddress(ip)  (HMAC-SHA-256, 32-char prefix)
       4. adminAuditRepository.createEntry(data, tx ?? prisma)
          [backend/src/database/repositories/admin-audit.repository.ts]
       on failure:
         - logger.error("admin_audit_write_failed", safe metadata)
         - throw new AuditPersistenceError()  -> 500 AUDIT_WRITE_FAILED
```

When a transaction client (`tx`) is supplied, the audit insert is part of the caller's database transaction. If the insert fails, the caller's business mutation is rolled back. When no client is supplied (e.g. standalone authentication events), the failure is still logged and returned as `500 AUDIT_WRITE_FAILED`, but no business mutation is attached to it.

## 3. Redaction

Two layers run at **write time** and again at **read time** (so legacy rows are also protected before leaving the API):

1. **Structural key redaction** (`redactSensitiveObject` / `redactSensitiveValue`):
   - Keys matching `password|secret|token|authorization|cookie|otp|recovery|secretEncrypted|passwordHash|refreshToken|accessToken|jwt` -> `[REDACTED]`.
   - Keys matching `phone|mobile|buyerPhone` -> `maskPhoneNumber(...)` (prefix + `***` + suffix).
   - `Date` values are preserved (serialized as ISO strings by `redactSensitiveValue`); `bigint` values are stringified; recursion depth is bounded (`[TRUNCATED]`).
2. **Free-text redaction** (`redactSensitiveText`):
   - E-mail addresses -> `[REDACTED_EMAIL]`
   - `Bearer ...` and JWT-shaped values -> `[REDACTED_TOKEN]`
   - `token|secret|password|passwd|api_key|authorization|refresh_token|access_token` assignments -> `key=[REDACTED]`
   - 32+ hex-character strings -> `[REDACTED_SECRET]`
   - Bangladeshi and international phone numbers -> `[REDACTED_PHONE]`
   - Length bounded: reason 500 chars; nested strings 2000 chars; error log messages 300 chars.

Tokens, passwords, OTPs, MFA secrets, recovery codes, raw phone numbers, raw e-mail addresses, and raw IPs are never persisted in audit rows.

## 4. Transactional Audit and Failure Handling

Audit writes share the business transaction for high-risk mutations:

- Staff creation, role changes, status changes, and role-permission replacement
- Feature flag and app configuration updates
- Backup trigger record creation (record-only; never claims `VERIFIED`)
- Content species/announcement/campaign mutations (including concurrent content-governance work)
- Support-grant request, approval, and revocation
- User/farm verification, status, suspension, deletion, and session revocation
- Platform billing plan, invoice, payment, refund, and provider-event mutations

If audit persistence fails inside a transaction, the transaction rolls back and the API returns `500 AUDIT_WRITE_FAILED` with error code `AUDIT_WRITE_FAILED`. The failure is logged as `admin_audit_write_failed` with `action`, `targetType`, `targetId`, `requestId`, `adminId`, `errorName`, and a redacted error message.

Authentication events (login failure/lockout, MFA, step-up, logout, password change) are standalone writes because they do not mutate a business aggregate.

## 5. Immutability and Tamper-Evidence Evaluation

**Enforced today:**

- Migration `0002` installs `pukurbondhu_prevent_audit_mutation()` and triggers `trg_admin_audit_logs_immutable` / `trg_audit_events_immutable` (`BEFORE UPDATE OR DELETE`).
- Any `UPDATE`/`DELETE` raises PostgreSQL SQLSTATE `42501` ("append-only and cannot be modified or deleted"), mapped by the API to `403 AUDIT_IMMUTABLE`.
- The audit router exposes `GET /` only; no update/delete endpoints exist.
- Verified by `tests/01-database-and-immutability.test.ts` and `tests/15-ab10-staff-governance-and-audit.test.ts`.

**Not provided (do not claim):**

- Not WORM storage; triggers can be disabled or dropped by a database owner/superuser.
- No hash chain, Merkle tree, per-entry signature, or external checkpoint; alteration by a privileged DB operator is not detectable by the application.
- No proven DB privilege separation between migration/owner and application runtime roles.
- No external append-only sink, SIEM forwarding, retention/legal-hold automation, or offsite archive.

## 6. Recorded Action Catalogue

### Authentication and Sessions (`admin/auth`)
`ADMIN_LOGIN_FAILED`, `ADMIN_LOGIN_LOCKED`, `ADMIN_PASSWORD_VERIFIED_MFA_PENDING`, `ADMIN_MFA_ENROLL_STARTED`, `ADMIN_MFA_FAILED`, `ADMIN_MFA_VERIFIED`, `ADMIN_STEP_UP_REQUIRED`, `ADMIN_STEP_UP_FAILED`, `ADMIN_STEP_UP_VERIFIED`, `ADMIN_PASSWORD_CHANGE_FAILED`, `ADMIN_PASSWORD_CHANGED`, `ADMIN_ALL_SESSIONS_REVOKED`, `ADMIN_LOGOUT`, `ADMIN_SESSION_REVOKED`

### Authorization and Privacy
`PERMISSION_ESCALATION_ATTEMPT` (`result=DENIED`), `FARM_SUPPORT_INSPECT`, `FARM_SUPPORT_INSPECT_DENIED` (`result=DENIED`)

### Staff Governance
`ADMIN_STAFF_CREATED`, `ADMIN_STAFF_ROLE_UPDATED`, `ADMIN_STAFF_STATUS_UPDATED`, `ADMIN_ROLE_PERMISSIONS_UPDATED`

### Support Access Grants
`SUPPORT_ACCESS_REQUESTED`, `SUPPORT_ACCESS_APPROVED`, `SUPPORT_ACCESS_REVOKED`

### User and Farm Governance
`USER_SUSPENDED`, `USER_REACTIVATED`, `USER_SESSIONS_REVOKED`, `USER_VERIFICATION_RECORDED`, `USER_DELETION_REQUEST_DECISION`, `FARM_VERIFICATION_RECORDED`, `FARM_STATUS_UPDATED`, `SUBSCRIPTION_CANCELED`

### Platform Billing (AB-07)
`PLAN_CREATED`, `PLAN_UPDATED`, `PLAN_PRICE_ADDED`, `INVOICE_CREATED`, `INVOICE_VOIDED`, `PAYMENT_ATTEMPT_CREATED`, `PAYMENT_ATTEMPT_UPDATED`, `PAYMENT_RECORDED`, `REFUND_REQUESTED`, `REFUND_APPROVED`, `REFUND_REJECTED`, `REFUND_EXECUTED`, `PROVIDER_EVENT_IMPORTED`, `SUBSCRIPTION_UPDATED`

### Configuration and Backup
`FEATURE_FLAG_UPDATED`, `APP_CONFIG_UPDATED`, `ADMIN_BACKUP_TRIGGERED`

### Support Desk
`SUPPORT_TICKET_CREATED`, `SUPPORT_TICKET_UPDATED`, `SUPPORT_TICKET_REPLIED`

### Content and Notifications (includes concurrent AB-08 work)
`SPECIES_CATALOG_UPSERTED`, `SPECIES_UPDATED`, `ANNOUNCEMENT_CREATED`, `ANNOUNCEMENT_UPDATED`, `CONTENT_EDITED`, `CONTENT_SUBMITTED_FOR_REVIEW`, `CONTENT_APPROVED`, `CONTENT_REJECTED`, `CONTENT_PUBLISHED`, `CONTENT_ARCHIVED`, `CAMPAIGN_CREATED`, `CAMPAIGN_AUDIENCE_PREVIEWED`, `CAMPAIGN_DISPATCHED`, `CAMPAIGN_PUSH_RETRY_QUEUED`

## 7. Read API

- `GET /api/v1/admin/audit-logs` requires `platform.audit.read`.
- Query filters:
  - `action` (case-insensitive substring)
  - `targetType` (exact)
  - `targetId` (exact)
  - `adminId` (UUID exact)
  - `requestId` (exact)
  - `reason` (case-insensitive substring)
  - `result` (`SUCCESS|DENIED|FAILURE`)
  - `from` / `to` (ISO-8601 datetime; `from <= to` enforced, otherwise `422`)
  - `page` (default 1), `pageSize` (1-100, default 25)
- Ordering: `createdAt DESC, id DESC`.
- Response: `{ logs: AdminAuditLogDto[], total, page, pageSize, requestId }`, including `admin: { id, displayName, role: { code } } | null`.
- `beforeJson`/`afterJson` are included only when the caller holds `platform.audit.details.read`.
- `reason` and payloads are redacted again at read time.

## 8. Security Event Feed

- `GET /api/v1/admin/staff/security-events` requires `platform.staff.security_events.read`.
- Searches `admin_audit_logs` restricted to the allow-list in `backend/src/modules/admin/staff/domain/security-events.ts`:
  `ADMIN_LOGIN_FAILED`, `ADMIN_LOGIN_LOCKED`, `ADMIN_MFA_ENROLL_STARTED`, `ADMIN_MFA_FAILED`, `ADMIN_MFA_VERIFIED`, `ADMIN_STEP_UP_FAILED`, `ADMIN_STEP_UP_REQUIRED`, `ADMIN_STEP_UP_VERIFIED`, `ADMIN_PASSWORD_CHANGE_FAILED`, `ADMIN_PASSWORD_CHANGED`, `ADMIN_ALL_SESSIONS_REVOKED`, `ADMIN_SESSION_REVOKED`, `PERMISSION_ESCALATION_ATTEMPT`, `FARM_SUPPORT_INSPECT_DENIED`, `SUPPORT_ACCESS_REQUESTED`, `SUPPORT_ACCESS_APPROVED`, `SUPPORT_ACCESS_REVOKED`, `ADMIN_STAFF_CREATED`, `ADMIN_STAFF_ROLE_UPDATED`, `ADMIN_STAFF_STATUS_UPDATED`, `ADMIN_ROLE_PERMISSIONS_UPDATED`, `USER_SUSPENDED`, `USER_REACTIVATED`, `USER_SESSIONS_REVOKED`.
- `action` query parameter must be in the allow-list (`422` otherwise).
- Supports the same correlation filters as the audit log API; `beforeJson`/`afterJson` require `platform.audit.details.read`.

## 9. Test Coverage

- `tests/01`: append-only triggers reject `UPDATE`/`DELETE` on audit tables.
- `tests/04`: `PERMISSION_ESCALATION_ATTEMPT` rows exist after denied calls; staff list omits secrets; deletion decision audited.
- `tests/05`: announcement, support reply, feature flag, and backup-trigger audit rows created with correct action/targetId.
- `tests/10`: least-privilege audit detail filtering; staff escalation and `SUPER_ADMIN` protection.
- `tests/15` (AB-10): 51-permission catalog, safe staff detail, suspend/restore with session revocation and correlated audit, self-change and last-super-admin protection, role-permission governance, security-event RBAC/detail gating, write/read redaction and correlation filters, audit failure rollback, and DB-level append-only enforcement.
