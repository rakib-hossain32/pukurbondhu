# PukurBondhu Admin Console — Database & Migrations

**Schema:** `backend/prisma/schema.prisma` (47 models, 29 enums)  
**Migrations:** `backend/prisma/migrations/`

## 1. Migration History

| Migration | Purpose | Notes |
|---|---|---|
| `0001_pukurbondhu_ecosystem` | Creates the full mobile + admin schema (all tables, enums, FKs, indexes) | Baseline schema generated in Phase 12A/12B |
| `0002_security_check_constraints_and_immutable_audit` | Adds financial/configuration CHECK constraints and append-only triggers for `admin_audit_logs` and `audit_events` | Verified by `tests/01` |
| `0003_ab03_admin_auth_hardening` | Adds `admin_sessions.mfaVerifiedAt`, `stepUpVerifiedAt`, `mfaFailedAttempts` (with non-negative CHECK) and sets `requiresMfa = true` for all admin roles | AB-03 authentication hardening; verified by `tests/01` and AB-03 auth suites |

Phase 12B added **no new migration**: the admin models already existed in `0001` with all required relations, and `0002` added the integrity guarantees. AB-03 added `0003_ab03_admin_auth_hardening` for session MFA/step-up state and universal role MFA policy. `npm run prisma:validate` passes.

Run commands:

- `npm run prisma:validate`
- `npm run prisma:migrate:deploy`
- `npm run db:seed` (requires `DATABASE_URL`; optionally `SEED_SUPER_ADMIN_EMAIL` / `SEED_SUPER_ADMIN_PASSWORD` ≥ 12 chars)

## 2. Admin-Specific Models — Purpose & Relationships

No duplicate `User`, `Farm` or `Subscription` tables were created; admin models reference the existing core tables by UUID.

| Model | Purpose | Key relationships |
|---|---|---|
| `AdminRole` | Internal role definitions (`SUPER_ADMIN`, `OPERATIONS_ADMIN`, `SUPPORT_AGENT`, `CONTENT_MANAGER`, `FINANCE_ADMIN`) with `requiresMfa` flag | `RolePermission[]`, `AdminAccount[]` |
| `AdminPermission` | Granular permission catalogue (15 codes such as `admin.dashboard.read`, `admin.users.manage`) | `RolePermission[]` |
| `AdminRolePermission` | Join table mapping roles to permissions (seeded/refreshed by `seedRbacAndCatalog`) | `AdminRole`, `AdminPermission` |
| `AdminAccount` | Internal administrator identity: email, display name, scrypt `passwordHash`, role, lockout fields, status | `role`, `mfa`, `sessions`, `auditLogs`, `assignedTickets`, `supportMessages`, `supportGrants` / `grantedSupportGrants`, `updatedSpecies`, `updatedSubscriptions`, `announcements`, `campaigns`, `updatedFlags`, `updatedConfigs`, `reviewedDeletions`, `initiatedBackups` |
| `AdminMFA` | Per-admin TOTP state: AES-256-GCM encrypted `secretEncrypted`, `isEnabled`, `verifiedAt`, hashed `recoveryCodeHashes[]` | 1–1 `AdminAccount` |
| `AdminSession` | Server-side session: SHA-256 `tokenHash`, `mfaVerified`, `mfaVerifiedAt`, `stepUpVerifiedAt`, `mfaFailedAttempts`, `ipHash`, user agent, expiry, revocation metadata | `admin` → `AdminAccount` |
| `AdminAuditLog` | Append-only administrative audit ledger (`action`, `targetType`, `targetId`, `reason`, `requestId`, `ipHash`, `beforeJson`, `afterJson`, `result`) | optional `admin` → `AdminAccount` |
| `SupportTicket` | Farmer helpdesk ticket with channel, priority, status, SLA due, CSAT, first response/resolution timestamps | optional `user` → `User`, `farm` → `Farm`, `assignedAdmin` → `AdminAccount`; `messages[]`, `accessGrants[]` |
| `SupportTicketMessage` | Threaded ticket messages / internal notes | `ticket` → `SupportTicket`; optional admin/user senders |
| `SupportAccessGrant` | Time-limited, reason-gated permission for an admin to inspect a farm (optionally tied to a ticket) | `admin`, `farm`, `ticket`, `grantedByAdmin` |
| `Announcement` | Bilingual platform advisories/announcements with publish window | `createdByAdmin` → `AdminAccount` |
| `NotificationCampaign` | Bilingual broadcast campaign with targeting, status, delivery count, push status | `createdByAdmin`; `notifications[]` |
| `FeatureFlag` | Runtime feature flags (key, enabled, rollout %, target env) | `updatedByAdmin` |
| `AppConfiguration` | Keyed JSON application configuration with minimum Android version metadata | `updatedByAdmin` |
| `AccountDeletionRequest` | PDPA deletion workflow for users (reason, status, review, scheduled erasure, execution timestamps) | `user` → `User`; `reviewedByAdmin` |
| `ApiRequestMetricLog` | Per-request telemetry (route group, method, normalized path, status, duration, source) written on response finish | None (append-only telemetry) |
| `BackupRecord` | Backup job/verification history (type, provider, status, size, checksum, notes) | optional `initiatedByAdmin` |

All admin tables use UUID primary keys and `@@map(...)` snake_case table names consistent with the core schema.
