# PukurBondhu Admin Console — Database & Migrations

**Schema:** `backend/prisma/schema.prisma` (current workspace schema; additive AB-04 through AB-11 changes, no duplicate tenant tables)
**Migrations:** `backend/prisma/migrations/`

## 1. Migration History

| Migration | Purpose | Notes |
|---|---|---|
| `0001_pukurbondhu_ecosystem` | Creates the full mobile + admin schema (all tables, enums, FKs, indexes) | Baseline schema generated in Phase 12A/12B |
| `0002_security_check_constraints_and_immutable_audit` | Adds financial/configuration CHECK constraints and append-only triggers for `admin_audit_logs` and `audit_events` | Verified by `tests/01` |
| `0003_ab03_admin_auth_hardening` | Adds `admin_sessions.mfaVerifiedAt`, `stepUpVerifiedAt`, `mfaFailedAttempts` (with non-negative CHECK) and sets `requiresMfa = true` for all admin roles | AB-03 authentication hardening; verified by `tests/01` and AB-03 auth suites |
| `0004_ab04_platform_rbac` | Adds `SupportAccessGrantStatus`, requester/approver/revoker columns and FKs, grant indexes, and approved/revoked separation CHECK constraints; invalidates legacy grants | AB-04; see `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md` |
| `0005_ab05_analytics_indexes` | Adds additive analytics indexes | Concurrent AB-05 work |
| `0006_ab07_billing_domain` | Adds subscription currency, billing enums/tables, append-only subscription/payment ledgers, plan catalog seed, and initial subscription events | AB-07; see `AB-07_BILLING_DOMAIN_REPORT.md`; verified by `tests/01` and `tests/12` |
| `0007_ab06_user_farm_lifecycle` | Adds append-only `platform_verification_records` evidence for user/farm verification, enums, indexes, reviewer FK, CHECK constraints, and immutable trigger | AB-06; no User/Farm columns or new farm status; verified by `tests/01` and `tests/13` |
| `0008_ab09_support_monitoring_indexes` | Adds additive indexes for support ticket listing, ticket-bound grant revocation, notification/campaign windows, and latest-backup lookup | AB-09; no existing columns, constraints, or data modified; verified by `tests/01`, `tests/13`, and `tests/14` |
| `0009_ab08_content_governance_notifications` | Adds content lifecycle enums/columns, `content_revisions` (immutable), campaign audience/push fields, and `notification_deliveries` | AB-08; see `AB-08_CONTENT_GOVERNANCE_REPORT.md`; additive with backfill of existing content lifecycle state; verified by `tests/01` and `tests/16` |
| `0010_ab11_database_integrity_retention` | Adds AB-11 indexes, one-active-cycle partial unique index, subscription price check, tenant-consistency triggers, and append-only truncate guards | AB-11; see `AB-11_DATABASE_OPTIMIZATION_INTEGRITY_TENANT_SECURITY_REPORT.md`; additive, no data rewrite; verified by `tests/01`, `tests/11`, and `tests/17` |

Phase 12B added **no new migration**: the admin models already existed in `0001` with all required relations, and `0002` added the integrity guarantees. AB-03 added `0003_ab03_admin_auth_hardening` for session MFA/step-up state and universal role MFA policy. AB-04 added `0004_ab04_platform_rbac` for support-grant lifecycle, actor separation, and expiry/revocation enforcement. AB-05 added additive analytics indexes in `0005_ab05_analytics_indexes`. AB-07 added the platform subscription and billing domain in `0006_ab07_billing_domain`. AB-06 added append-only verification evidence in `0007_ab06_user_farm_lifecycle`. AB-09 added only additive support/monitoring indexes in `0008_ab09_support_monitoring_indexes`; it performs no destructive schema or data changes. AB-08 added `0009_ab08_content_governance_notifications` (additive; backfills lifecycle state from existing publication flags). **AB-10 added no migration:** staff governance and audit hardening use the existing `admin_accounts`, `admin_roles`, `admin_permissions`, `admin_role_permissions`, `admin_sessions`, and `admin_audit_logs` schema and triggers. **AB-11 added `0010_ab11_database_integrity_retention`** (additive indexes, one-active-cycle partial unique index, subscription price check, tenant-consistency triggers, and truncate guards; no data rewrite). `npm run prisma:validate` passes and `tests/01` expects all ten migrations.

Run commands:

- `npm run prisma:validate`
- `npm run prisma:migrate:deploy`
- `npm run db:seed` (requires `DATABASE_URL`; optionally `SEED_SUPER_ADMIN_EMAIL` / `SEED_SUPER_ADMIN_PASSWORD` ≥ 12 chars)

### 1.1 AB-06 verification ledger details

Migration `0007_ab06_user_farm_lifecycle` is additive and performs no backfill:

1. Creates `PlatformVerificationTarget` (`USER`, `FARM`) and `PlatformVerificationDecision` (`VERIFIED`, `REJECTED`).
2. Creates `platform_verification_records` (`id`, `targetType`, `targetId`, `decision`, `evidenceReference`, `reason`, `verifiedByAdminId`, `createdAt`).
3. Adds CHECK constraints requiring trimmed evidence length 3-500 and reason length 5-400.
4. Adds indexes on `(targetType, targetId, createdAt)` and `(decision, createdAt)` and an `onDelete: SetNull` reviewer FK to `admin_accounts`.
5. Installs `trg_platform_verification_records_immutable` using the existing `pukurbondhu_prevent_audit_mutation()` function from migration 0002; UPDATE and DELETE are rejected.

`targetId` is polymorphic and therefore has no FK to `users` or `farms`; the AB-06 services validate target existence before insertion. No User/Farm column was added and no Farm status was invented. After deploying this migration, run `npm run db:seed` to upsert the 51-permission RBAC catalog and updated role mappings.

## 2. Admin-Specific Models — Purpose & Relationships

No duplicate `User`, `Farm` or `Subscription` tables were created; admin models reference the existing core tables by UUID.

| Model | Purpose | Key relationships |
|---|---|---|
| `AdminRole` | Internal role definitions (`SUPER_ADMIN`, `OPERATIONS_ADMIN`, `SUPPORT_AGENT`, `CONTENT_MANAGER`, `FINANCE_ADMIN`) with `requiresMfa` flag | `RolePermission[]`, `AdminAccount[]` |
| `AdminPermission` | Granular permission catalogue (51 `platform.*` codes including user/farm lifecycle and staff security-event permissions; legacy `admin.*` rows are deleted by the seed) | `RolePermission[]` |
| `AdminRolePermission` | Join table mapping roles to permissions (seeded/refreshed by `seedRbacAndCatalog`) | `AdminRole`, `AdminPermission` |
| `AdminAccount` | Internal administrator identity: email, display name, scrypt `passwordHash`, role, lockout fields, status | `role`, `mfa`, `sessions`, `auditLogs`, `assignedTickets`, `supportMessages`, `supportGrants` (targeted) / `requestedSupportGrants` / `approvedSupportGrants` / `revokedSupportGrants`, `updatedSpecies`, `updatedSubscriptions`, `announcements`, `campaigns`, `updatedFlags`, `updatedConfigs`, `reviewedDeletions`, `verificationRecords`, `initiatedBackups` |
| `AdminMFA` | Per-admin TOTP state: AES-256-GCM encrypted `secretEncrypted`, `isEnabled`, `verifiedAt`, hashed `recoveryCodeHashes[]` | 1–1 `AdminAccount` |
| `AdminSession` | Server-side session: SHA-256 `tokenHash`, `mfaVerified`, `mfaVerifiedAt`, `stepUpVerifiedAt`, `mfaFailedAttempts`, `ipHash`, user agent, expiry, revocation metadata | `admin` → `AdminAccount` |
| `AdminAuditLog` | Append-only administrative audit ledger (`action`, `targetType`, `targetId`, `reason`, `requestId`, `ipHash`, `beforeJson`, `afterJson`, `result`) | optional `admin` → `AdminAccount` |
| `SupportTicket` | Farmer helpdesk ticket with channel, priority, status, SLA due, CSAT, first response/resolution timestamps | optional `user` → `User`, `farm` → `Farm`, `assignedAdmin` → `AdminAccount`; `messages[]`, `accessGrants[]` |
| `SupportTicketMessage` | Threaded ticket messages / internal notes | `ticket` → `SupportTicket`; optional admin/user senders |
| `SupportAccessGrant` | Time-limited, reason-gated, ticket-bound permission for an admin to inspect a farm; lifecycle `PENDING -> APPROVED -> REVOKED` with derived expiry | `admin` (target), `farm`, `ticket`, `requestedByAdmin`, `approvedByAdmin`, `revokedByAdmin`; separation and revoked-timestamp CHECK constraints |
| `Announcement` | Bilingual platform advisories/announcements with publish window | `createdByAdmin` → `AdminAccount` |
| `NotificationCampaign` | Bilingual broadcast campaign with targeting, status, delivery count, push status | `createdByAdmin`; `notifications[]` |
| `FeatureFlag` | Runtime feature flags (key, enabled, rollout %, target env) | `updatedByAdmin` |
| `AppConfiguration` | Keyed JSON application configuration with minimum Android version metadata | `updatedByAdmin` |
| `AccountDeletionRequest` | PDPA deletion workflow for users (reason, status, review, scheduled erasure, execution timestamps); execution archives owned farms, cancels active subscriptions, anonymizes memberships/OTP phones, and terminalizes the user | `user` → `User`; `reviewedByAdmin` |
| `PlatformVerificationRecord` | Append-only platform verification evidence for `USER` or `FARM` (`VERIFIED`/`REJECTED`, evidence reference, reason, reviewer, timestamp) | optional `verifiedByAdmin` → `AdminAccount` (`SET NULL`); immutable trigger blocks UPDATE/DELETE |
| `ApiRequestMetricLog` | Per-request telemetry (route group, method, normalized path, status, duration, source) written on response finish | None (append-only telemetry) |
| `BackupRecord` | Backup job/verification history (type, provider, status, size, checksum, notes) | optional `initiatedByAdmin` |

All admin tables use UUID primary keys and `@@map(...)` snake_case table names consistent with the core schema.

## 3. AB-07 Platform Billing Models

AB-07 keeps the existing farm-sale `Payment` table isolated and adds platform billing models:

| Model | Purpose | Key integrity |
|---|---|---|
| `Subscription.currency` | Platform billing currency anchor, backfilled from `farms.currency` | 3-letter uppercase CHECK; `(currency, status)` index |
| `BillingPlan` | Catalog metadata for the five fixed `SubscriptionPlan` codes | Unique `code`; migration seeds codes with empty entitlements and no prices |
| `BillingPlanPrice` | Effective-dated price history | Unique `(planId, currency, billingInterval, effectiveFrom)`; non-negative amount |
| `SubscriptionEvent` | Append-only subscription lifecycle history | Immutable trigger; indexes by subscription/farm and `createdAt` |
| `BillingPeriod` | Billing period window and amount due | `periodEnd > periodStart`; non-negative amount; unique subscription/start/end; service overlap check |
| `Invoice` | Platform invoice and payment/refund totals | `amountPaid <= totalAmount`; `amountRefunded <= amountPaid`; `PAID` requires full payment; unique invoice number and billing period |
| `PaymentAttempt` | Payment attempt lifecycle and failure metadata | Unique `(invoiceId, attemptNumber)`; positive amount |
| `BillingPayment` | Verified append-only payment ledger | Unique `(provider, providerTransactionId)`; unique `paymentAttemptId`; evidence/verifier CHECK; immutable trigger |
| `RefundRequest` | Four-eyes refund workflow and execution evidence | Requester/reviewer separation CHECK; execution evidence CHECK; partial unique executed provider reference |
| `BillingProviderEvent` | Imported provider evidence and reconciliation state | Unique `(provider, providerTransactionId, eventType)`; exactly one target when `MATCHED` |

See `AB-07_BILLING_DOMAIN_REPORT.md` for the full domain model, invariants, migration plan, API contract, and operational requirements.

## 4. AB-08 Content Governance and Notification Models

Migration `0009_ab08_content_governance_notifications` is additive and preserves existing content rows:

### 4.1 Enums and existing-table changes

- Adds `ContentLifecycleStatus` (`DRAFT`, `IN_REVIEW`, `APPROVED`, `REJECTED`, `PUBLISHED`, `ARCHIVED`), `ContentEntityType` (`SPECIES`, `ANNOUNCEMENT`), `NotificationChannel` (`IN_APP`, `PUSH`), and `NotificationDeliveryStatus` (`PENDING`, `PROCESSING`, `DELIVERED`, `RETRY_PENDING`, `FAILED`, `DEAD_LETTER`, `NOT_CONFIGURED`).
- Extends `CampaignStatus` with `PROCESSING` and `PARTIAL_FAILED`.
- Adds `species.lifecycleState` and `species.version` with a positive-version CHECK and an index on `(lifecycleState, isPublished, status)`. Existing rows are backfilled from legacy `status`/`isPublished` flags.
- Adds `announcements.lifecycleState` and `announcements.version` with a positive-version CHECK and an index on `(lifecycleState, isPublished)`. Existing rows are backfilled from `isPublished`.
- Adds campaign audience and push-audit columns to `notification_campaigns`: `audienceCriteriaJson`, `audienceHash`, `audienceCount` (non-negative CHECK), `audiencePreviewedAt`, `pushAttemptedAt`, `pushCompletedAt`, and `pushLastError`, plus an `audienceHash` index.

### 4.2 `content_revisions`

`content_revisions` stores one immutable snapshot per content mutation: `id`, `contentType`, `contentId` (polymorphic UUID), `version`, `action`, `fromState`, `toState`, `snapshotJson`, `changeNote`, `changedByAdminId`, and `createdAt`. The table has:

- A unique index on `(contentType, contentId, version)` and a history lookup index on `(contentType, contentId, createdAt)`.
- A positive-version CHECK, non-empty action CHECK, and change-note length CHECK.
- A `changedByAdminId` FK to `admin_accounts` with `ON DELETE SET NULL`.
- Trigger `trg_content_revisions_immutable` using the existing `pukurbondhu_prevent_audit_mutation()` function; UPDATE and DELETE are rejected.

### 4.3 `notification_deliveries`

`notification_deliveries` is the per-recipient, per-channel delivery ledger for campaigns: `id`, `campaignId`, `userId`, `notificationId`, `channel`, `status`, `attemptCount`, `maxAttempts`, `nextAttemptAt`, `lastAttemptAt`, `deliveredAt`, provider response fields (`provider`, `providerMessageId`, `providerStatusCode`, `providerErrorCode`, `providerResponseJson`), `lastError`, and timestamps. Integrity rules:

- Unique `(campaignId, userId, channel)` and unique `notificationId`.
- CHECK `attemptCount >= 0`, `maxAttempts >= 1`, and `attemptCount <= maxAttempts`.
- Indexes on `(campaignId, channel, status)`, `(status, nextAttemptAt)`, and `userId`.
- `campaignId` FK cascades on campaign deletion; `userId` and `notificationId` FKs use `ON DELETE SET NULL` so delivery history survives user/notification removal.

### 4.4 Migration and deployment notes

1. Take a verified database backup before deployment.
2. Run `npm run prisma:validate` and `npm run prisma:generate`.
3. Apply forward-only migration: `npm run prisma:migrate:deploy`.
4. Run `npm run db:seed` to seed RBAC permissions and default species. The permission catalog remains at 51 permissions; AB-08 adds no new permission code. Seeded species are marked `PUBLISHED`.
5. Verify `tests/01-database-and-immutability.test.ts` and `tests/16-ab08-content-governance-notifications.test.ts`.

The migration contains no destructive DDL and no secrets. Rollback is by restoring the pre-deployment backup or by shipping a reviewed forward migration; manual deletion of revision/delivery evidence is not an approved rollback procedure.

## 5. AB-09 Support and Monitoring Indexes

Migration `0008_ab09_support_monitoring_indexes` is additive and creates no tables or columns:

| Index | Supports |
|---|---|
| `support_tickets(status, createdAt)` | Status-filtered ticket lists and terminal-state workflows |
| `support_tickets(createdAt)` | Newest-first ticket pagination |
| `support_access_grants(ticketId, status)` | Revoking `PENDING`/`APPROVED` grants when a ticket becomes terminal |
| `notifications(createdAt)` | Rolling-window in-app notification counts |
| `notification_campaigns(createdAt)` | Rolling-window campaign delivery aggregates |
| `backup_records(createdAt)` | Latest-backup lookup and bounded verification candidate scan |

`tests/14-ab09-monitoring-and-health.test.ts` verifies these index names appear in PostgreSQL `EXPLAIN` plans with sequential scans disabled. Existing `api_request_metric_logs(createdAt)` and `sync_operations(status, createdAt)` indexes support the remaining bounded monitoring queries.

## 6. AB-11 Database Integrity and Retention

Migration `0010_ab11_database_integrity_retention` is forward-only and additive:

1. Creates 16 B-tree indexes for lookup, ordering, retention, and monitoring query patterns.
2. Creates the partial unique index `culture_cycles_one_active_per_pond_key` on `culture_cycles("pondId") WHERE "status" = 'ACTIVE'`.
3. Adds `subscriptions_monthly_price_nonneg` as a `NOT VALID` check constraint so new invalid writes are rejected without a blocking legacy scan.
4. Adds 21 `BEFORE INSERT/UPDATE` tenant-consistency triggers covering farm-domain records and platform billing records.
5. Adds six `BEFORE TRUNCATE` guards for immutable ledgers: `admin_audit_logs`, `audit_events`, `subscription_events`, `billing_payments`, `platform_verification_records`, and `content_revisions`.

Deployment notes:

1. Take and verify a backup before applying the migration.
2. Run the preflight checks in `AB-11_DATABASE_OPTIMIZATION_INTEGRITY_TENANT_SECURITY_REPORT.md` (duplicate active cycles, negative subscription prices, and cross-farm references).
3. Rehearse on staging, then run `npm run prisma:validate`, `npm run prisma:generate`, and `npm run prisma:migrate:deploy`.
4. Run `tests/01`, `tests/11`, and `tests/17`.

The migration contains no destructive DDL or data rewrite. Rollback is by restoring the pre-deployment backup or shipping a reviewed forward migration; do not edit an applied migration. PostgreSQL RLS remains deferred because the current shared `pg.Pool` does not propagate request-scoped tenant context. The retention service (`src/database/retention/`) is dry-run by default, bounded to 1-1000 rows per table per run, and is not exposed as an HTTP endpoint or automatic scheduler.
