# PukurBondhu Admin Console — Audit Specification

## 1. Data Model (`AdminAuditLog`, table `admin_audit_logs`)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | primary key |
| `adminId` | UUID? | optional (null for unknown-email login attempts); FK `admin_accounts` `onDelete: SetNull` |
| `action` | String | uppercase action code (catalogue below) |
| `targetType` | String | e.g. `support_ticket`, `farm`, `feature_flag` |
| `targetId` | String | target identifier or permission code |
| `reason` | String | human/operator reason |
| `requestId` | String | matches `x-request-id` / generated request ID |
| `ipHash` | String | HMAC-SHA-256 of client IP (`AUDIT_IP_SALT`), truncated to 32 chars; raw IP never stored |
| `beforeJson` / `afterJson` | Json? | redacted snapshots (`redactSensitiveObject`) |
| `result` | `AuditResult` | `SUCCESS` (default) · `DENIED` · `FAILURE` |
| `createdAt` | DateTime | set at insert |

Indexes: `(adminId, createdAt)`, `(action, createdAt)`, `(targetType, targetId)`.

## 2. Write Pipeline

```text
service or guard
  -> writeAdminAuditLog(params)                [admin/audit-logs/audit-writer.ts]
  -> AuditLogsService.writeAuditLog            [audit-logs.service.ts]
       - redactSensitiveObject(before/after)   (password|secret|token|otp|recovery|jwt -> [REDACTED], phones masked)
       - hashIpAddress(ip)                     (HMAC-SHA-256)
  -> AuditLogsRepository.createAuditEntry      (Prisma insert)
```

Any failure in `before`/`after` payloads containing sensitive keys is neutralised before persistence. Tokens, passwords, OTPs, MFA secrets and recovery codes are never written to the ledger.

## 3. Immutability (Database Engine)

- Migration `0002` creates `pukurbondhu_prevent_audit_mutation()` and triggers `trg_admin_audit_logs_immutable` / `trg_audit_events_immutable` (`BEFORE UPDATE OR DELETE`).
- Any UPDATE/DELETE raises PostgreSQL SQLSTATE `42501` ("append-only and cannot be modified or deleted").
- API error handler maps this to HTTP `403 AUDIT_IMMUTABLE`.
- No mutation endpoints are exposed (`admin/audit-logs` router only defines `GET /`).
- Verified in `tests/01-database-and-immutability.test.ts`.

## 4. Recorded Action Catalogue (30 actions)

### Authentication & Sessions (`admin/auth`)
`ADMIN_LOGIN_FAILED`, `ADMIN_LOGIN_LOCKED`, `ADMIN_LOGIN_SUCCESS`, `ADMIN_PASSWORD_VERIFIED_MFA_PENDING`, `ADMIN_MFA_ENROLL_STARTED`, `ADMIN_MFA_FAILED`, `ADMIN_MFA_VERIFIED`, `ADMIN_LOGOUT`, `ADMIN_SESSION_REVOKED`

### Authorization & Privacy
`PERMISSION_ESCALATION_ATTEMPT` (guard, `result=DENIED`), `SUPPORT_ACCESS_GRANTED`, `FARM_SUPPORT_INSPECT`, `FARM_SUPPORT_INSPECT_DENIED` (`result=DENIED`)

### User & Account Governance
`USER_SUSPENDED`, `USER_REACTIVATED`, `USER_DELETION_REQUEST_DECISION`

### Staff Management
`ADMIN_STAFF_CREATED`, `ADMIN_STAFF_ROLE_UPDATED`, `ADMIN_STAFF_STATUS_UPDATED`

### Platform & Content
`SUBSCRIPTION_UPDATED`, `SPECIES_CATALOG_UPSERTED`, `ANNOUNCEMENT_CREATED`, `CAMPAIGN_CREATED`, `CAMPAIGN_DISPATCHED`, `FEATURE_FLAG_UPDATED`, `APP_CONFIG_UPDATED`, `ADMIN_BACKUP_TRIGGERED`

### Support Desk
`SUPPORT_TICKET_CREATED`, `SUPPORT_TICKET_UPDATED`, `SUPPORT_TICKET_REPLIED`

## 5. Read API

- `GET /api/v1/admin/audit-logs` — permission `admin.audit.read`.
- Query: `action` (contains, case-insensitive), `targetType` (exact), `result` (`SUCCESS|DENIED|FAILURE`), `page`, `pageSize` (max 100, default 25).
- Response: `{ logs: AdminAuditLogDto[], total, page, pageSize, requestId }`, newest first, including `admin { id, displayName, role { code } } | null`.

## 6. Test Coverage

- `tests/04`: PERMISSION_ESCALATION_ATTEMPT rows exist after denied calls; staff list omits secrets; deletion decision audited.
- `tests/05`: announcement, support reply, feature flag and backup-trigger audit rows created with correct action/targetId.
