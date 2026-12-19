# PukurBondhu - Database and Tenant Isolation Audit

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Prisma schema, migrations, constraints, financial data types, transaction boundaries, retention, and farm/user tenant isolation
**Mode:** Read-only audit. No schema or migration was changed and no destructive command was run.

## 1. Executive Verdict

The database is a credible PostgreSQL foundation for a modular monolith, with UUID primary keys, foreign keys, useful composite indexes, Decimal financial fields, and two migrations including check constraints and append-only audit triggers. It is **not sufficient for production multi-tenant SaaS administration** in its current form.

Verified blockers and material gaps:

- **P0 cross-tenant access:** Admin support access can be self-granted by a `SUPPORT_AGENT` and used to inspect another tenant's farm (`API-04`/`API-05`). This is primarily an authorization defect, not a missing database table.
- **P1 billing model gap:** `Subscription` has a unique `farmId` and only current plan/status/price/end date. There are no subscription billing, payment, invoice, refund, reconciliation, or event-history models. Existing `Payment` belongs to farm sales.
- **P1 deletion integrity gap:** executing an account deletion anonymizes the `User` row and revokes sessions, but leaves an `ACTIVE` farm owned by that user, plus subscription and member records (`PRIV-07`).
- **P1 state integrity gap:** `DELETED -> ACTIVE` reactivation is allowed (`PRIV-08`); no database or service transition guard prevents it.
- **P2 defense-in-depth gap:** tenant isolation is application-layer only; no PostgreSQL row-level security (RLS). Mobile farm scope is enforced in code, while Admin global access relies on permissions and field scoping.
- **P2 audit immutability limit:** append-only triggers block UPDATE/DELETE on `admin_audit_logs` and `audit_events`, but the application role can still INSERT arbitrary rows; there is no hash chain, WORM/object-lock sink, or external tamper evidence.
- **P2 retention gap:** no cleanup/partitioning for request metrics, sessions, idempotency records, notifications, or audit retention.

## 2. Verified Schema Inventory

Schema: `backend/prisma/schema.prisma` (PostgreSQL, Prisma 7). Migrations:

- `backend/prisma/migrations/0001_pukurbondhu_ecosystem/migration.sql`
- `backend/prisma/migrations/0002_security_check_constraints_and_immutable_audit/migration.sql`

Key models and constraints verified:

| Area | Models | Key constraints / indexes |
|---|---|---|
| Identity | `User`, `UserSession`, `OtpChallenge` | UUID IDs; unique phone; `User` indexes `[status, createdAt]`, `[lastActiveAt]`; session FK cascade to user; `[userId, revokedAt]` |
| Farms and members | `Farm`, `FarmMember`, `MemberPondScope` | `Farm.ownerUserId`; indexes `[ownerUserId, status]`, `[districtBn, status]`, `[createdAt]`; unique `[farmId, phone]`; member/pond scope indexes; no farm soft delete |
| Aquaculture operations | `Pond`, `CultureCycle`, `StockingEvent`, `FishTransfer`, `FeedProduct`, `FeedPurchase`, `FeedLog`, `InventoryMovement`, `WaterQualityLog`, `MortalityLog`, `GrowthSample`, `Expense`, `Harvest`, `Sale`, `Payment`, `Task`, `Approval` | Farm-scoped FKs with cascade/set-null behaviors; composite indexes on farm/cycle/date; check constraints added in migration 0002 for positive quantities, non-negative costs, payment amounts, etc. |
| Sync and platform | `AuditEvent`, `SyncOperation`, `IdempotencyRecord`, `Attachment`, `Notification` | Sync indexes; `Notification` index `[userId, readAt, createdAt]`; `Attachment` farm/entity indexes; no retention/cleanup |
| Subscription | `Subscription` | **Unique `farmId`**; `monthlyPriceBdt Decimal(14,2)`; indexes `[plan, status]`, `[endAt]`; no payment/refund/event tables |
| Admin identity | `AdminRole`, `AdminPermission`, `AdminRolePermission`, `AdminAccount`, `AdminMFA`, `AdminSession` | Role/permission many-to-many; admin status/role index; session index `[adminId, revokedAt, expiresAt]`; cascade FKs |
| Admin audit | `AdminAuditLog` | `adminId` nullable with `ON DELETE SET NULL`; indexes `[adminId, createdAt]`, `[action, createdAt]`, `[targetType, targetId]`; append-only trigger in migration 0002 |
| Support | `SupportTicket`, `SupportTicketMessage`, `SupportAccessGrant` | Ticket status/priority/createdAt index; assignee/status index; messages cascade on ticket; grant `[adminId, farmId, expiresAt]`; optional `ticketId`; no unique/check preventing self-grant |
| Content and config | `Species`, `Announcement`, `NotificationCampaign`, `FeatureFlag`, `AppConfiguration` | Species unique code; announcement publish index; campaign status/createdAt index; flag/config admin updater FKs; no content version table |
| Operations | `AccountDeletionRequest`, `ApiRequestMetricLog`, `BackupRecord` | Deletion status/requestedAt and user/status indexes; metric `[createdAt]`, `[routeGroup, statusCode, createdAt]`; backup status/createdAt index |

## 3. Financial Data Integrity

- Monetary and quantity fields across `Sale`, `Payment`, `Expense`, `Harvest`, `StockingEvent`, `FeedPurchase`, `FeedLog`, `Subscription`, and related models use Prisma `Decimal` with explicit precision/scale.
- `Subscription.monthlyPriceBdt` is `Decimal(14,2)`, but `dashboard.service.ts:186` converts it to JavaScript `Number` before summing (`activeMrrBdt += Number(sub.monthlyPriceBdt)`). For large data sets this loses decimal exactness and is not a recognized-revenue calculation.
- `Payment` (`schema.prisma:818`) represents farm-sale payments. It must not be used as platform subscription billing without an explicit domain mapping; no such mapping exists.
- There is no currency field on subscription payments/refunds because those models do not exist; the dashboard hardcodes `currency: BDT`.
- There is no billing ledger, invoice, refund, or reconciliation state, so the backend cannot produce authoritative revenue, refund, outstanding, or collected amounts.

## 4. Migration and Constraint Assessment

### 4.1 Verified Strengths

- Migration 0001 creates the full relational ecosystem with foreign keys and indexes.
- Migration 0002 adds database check constraints for pond area, stocking counts/biomass/cost, feed quantities/costs, expenses, harvest weight/count/gross, sales weight/net/received/due, payments, feature flag rollout bounds, and support CSAT bounds (`0002_security_check_constraints_and_immutable_audit/migration.sql:3-42`).
- Migration 0002 installs triggers that reject UPDATE/DELETE on `admin_audit_logs` and `audit_events` with `42501` (`migration.sql:44-71`).
- `npm run prisma:validate` passes.

### 4.2 Verified Gaps

- No database check/constraint for `User.status` transition rules (`DELETED -> ACTIVE`).
- No database constraint preventing `SupportAccessGrant` self-grant or requiring ticket-farm consistency; these must be service invariants plus tests.
- No soft-delete or retention columns on `Farm`, and no farm status history/verification record.
- No partition/retention strategy for `api_request_metric_logs`, `idempotency_records`, `admin_sessions`, `notifications`, or `admin_audit_logs`.
- No RLS policies on tenant-owned tables (`farms`, `farm_members`, `ponds`, `culture_cycles`, etc.).
- Append-only trigger is not WORM: privileged/app role inserts are expected; an attacker with DB write access could still insert false records or disable triggers if DDL privileges exist.
- Migration 0002 is additive and safe; any future schema additions must be forward-only, reviewed, and accompanied by backfill/rollback plans. No destructive migration is authorized in AB-01.

## 5. Transaction Boundaries and Referential Integrity

### 5.1 Verified Transaction Usage

- User suspension/reactivation uses a transaction to update status and revoke sessions (`users.service.ts:106-122`).
- Deletion decision uses a transaction to update the request and anonymize the user/revoke sessions (`users.service.ts:64-82`).
- Support ticket status/message updates use transactions where ticket and message state must stay consistent (`support.service.ts`).
- Staff role/status updates and session revocation are intended to be transactional in the staff service/repository.
- MFA verification updates MFA state, session hash/expiry, and last login in a transaction (`admin-auth.service.ts:290-315`).

### 5.2 Verified Transaction Gaps

- Audit writes are generally performed **after** business transactions commit (`users.service.ts:83-97`, `farms.service.ts:59-76`, `content.service.ts`, `subscriptions.service.ts`, `configuration.service.ts`, `backup.service.ts`). If the audit insert fails, the business change may already be committed while the API returns an error, or the change may lack an audit record. High-risk mutations need an outbox/transactional audit strategy.
- `request-context.ts` writes request metrics asynchronously after response finish; failures are not correlated with the response.
- No explicit serializable/isolation policy is documented for sensitive financial or grant operations.
- No database-level constraint prevents duplicate campaign dispatch or repeated terminal deletion decisions; application checks are incomplete (`API-21`, `PRIV-09`).

### 5.3 Referential Integrity and Deletion Semantics

- Most tenant-owned child rows use `onDelete: Cascade` to their farm/pond/cycle, which protects orphan rows when a parent is physically deleted.
- `SupportTicket.userId/farmId`, `SupportAccessGrant.ticketId`, `AdminAuditLog.adminId`, and admin updater FKs use `SetNull`, preserving history when an account is removed.
- Account deletion is logical/anonymization, not physical deletion: the `User` row remains with `status = DELETED`, phone replaced by `deleted:<id>`, and display name replaced. `Farm.ownerUserId` still references that user, and farm/subscription/member records remain active (`PRIV-07`).
- There is no documented retention/anonymization rule for farms, subscriptions, support tickets, notifications, attachments, or audit data after account deletion.
- There is no soft-delete strategy for `Farm`; a farm is either present or physically deleted, with no lifecycle history.

## 6. Tenant Isolation Assessment

### 6.1 Mobile Farm Scope (Verified Strength)

`backend/src/common/guards/farm-scope.guard.ts` and `farm-scope.repository.ts` enforce mobile access:

- Owner or accepted active `FarmMember` membership is resolved for the farm.
- Role permissions are checked per action for `OWNER`, `MANAGER`, `WORKER`, `ACCOUNTANT`.
- Worker pond scopes are checked with `MemberPondScope`.
- Repository helpers resolve farm/pond/cycle/harvest/sale/expense ownership before action.

This is a strong application-layer control for mobile endpoints, but it is not backed by PostgreSQL RLS.

### 6.2 Admin Global Access (Verified Risk)

- Admin read endpoints intentionally span tenants. Authorization is permission-gated, not farm-membership-gated.
- `GET /admin/farms` returns subscription plan/status to `SUPPORT_AGENT`, exceeding least privilege (`PRIV-03`).
- `POST /admin/farms/:farmId/support-access-grants` requires only `admin.support.manage`; `SUPPORT_AGENT` holds that permission and can target itself (`API-04`).
- `GET /admin/farms/:farmId/support-inspect` then accepts that self-granted active grant and returns farm/pond data (`API-05`). This is a verified cross-tenant access breach.
- Support inspection has useful controls: `x-support-reason` >= 8 characters, redaction, audit event, and `SUPPORT_AGENT` grant check (`admin-support-access.guard.ts:13-100`). The missing self-grant/approver/ticket-farm/revoke controls defeat the intended independent authorization.
- No RLS provides a second line of defense if an Admin query forgets a scope filter.

### 6.3 Required Tenant Controls

1. Remove `admin.support.manage` from `SUPPORT_AGENT`; split grant request/approve/use permissions.
2. Require independent approval, active ticket bound to the same farm, explicit reason, bounded expiry, and revocation.
3. Scope Admin responses by field-level permissions; never return raw owner/finance PII without matching permission.
4. Add service-level object checks for all future detail/verify/refund endpoints.
5. Consider PostgreSQL RLS for tenant-owned tables as defense in depth, using a trusted session context set by the repository layer. RLS does not replace service checks and must not break mobile sync transactions.

## 7. Findings

| ID | Priority | Finding | Evidence | Required action |
|---|---|---|---|---|
| `AB-DB-01` | P0 | Cross-tenant support inspection via self-grant | `farms.routes.ts:23-36`; `farms.service.ts:32-78`; `admin-support-access.guard.ts:46-77` | Split permissions, independent approval, ticket-farm binding, revoke API, negative tests |
| `AB-DB-02` | P1 | No subscription billing/payment/refund/event models | `schema.prisma:986-1006`; existing `Payment` at `818` is farm-sale payment | Design authoritative billing ledger before revenue analytics/refunds |
| `AB-DB-03` | P1 | Account deletion leaves active farm/subscription/member graph | `users.repository.ts:100-109`; `PRIV-07` | Define retention/ownership transfer/archive policy; make execution idempotent and auditable |
| `AB-DB-04` | P1 | `DELETED -> ACTIVE` transition allowed | `users.service.ts:105-132`; `users.repository.ts:115-123`; `PRIV-08` | Enforce allowed transitions in service and tests; never reactivate erased PII without explicit exception workflow |
| `AB-DB-05` | P2 | No farm soft-delete, verification, status-history, or audit linkage | `schema.prisma:281-328` | Add lifecycle/verification history models only after domain requirements are approved |
| `AB-DB-06` | P2 | Append-only audit trigger is not tamper-evident/WORM | `0002_...migration.sql:44-71` | Add hash chain/checkpoint and/or immutable external sink; restrict DB privileges |
| `AB-DB-07` | P2 | Unbounded operational tables | `ApiRequestMetricLog`, `IdempotencyRecord`, `AdminSession`, `Notification` models | Add retention jobs/partitions and indexes based on query plans |
| `AB-DB-08` | P2 | Subscription current-state-only model | `Subscription` unique `farmId`; no event table | Add subscription event/history and billing entities without duplicating existing farm payment domain |
| `AB-DB-09` | P2 | No DB/application constraints for grant self-grant or ticket-farm consistency | `SupportAccessGrant` schema; `farms.service.ts` | Enforce in service + DB checks where stable; add invariant tests |
| `AB-DB-10` | P2 | Decimal converted to JS Number in MRR aggregation | `dashboard.service.ts:186` | Aggregate Decimal in SQL or decimal library; never sum money as floating point |
| `AB-DB-11` | P2 | Audit writes after business transaction | Multiple services; `audit-writer.ts` | Transactional outbox or same-transaction audit for high-risk mutations |
| `AB-DB-12` | P2 | No RLS defense in depth | `schema.prisma`, migrations | Evaluate RLS with repository session context; keep app-layer guards |

## 8. Requirement Classification

| Requirement | Classification | Evidence / gap |
|---|---|---|
| Primary keys | `IMPLEMENTED AND VERIFIED` | UUID IDs across domain/Admin models |
| Foreign keys | `IMPLEMENTED AND VERIFIED` | Prisma relations and migration FKs; cascade/set-null behavior verified |
| Unique constraints | `IMPLEMENTED AND VERIFIED` | User phone, farm member `[farmId, phone]`, species code, subscription `farmId`, role/permission codes |
| Composite indexes | `IMPLEMENTED AND VERIFIED` | Farm, member, sync, metrics, audit, ticket, session indexes |
| Tenant-scoped queries | `PARTIALLY IMPLEMENTED` | Mobile farm scope is strong; Admin support grant bypass and no RLS |
| Decimal fields for financial values | `IMPLEMENTED AND VERIFIED` | Decimal columns across sales/payments/expenses/harvest/stocking/feed/subscription; JS conversion is a defect |
| Transaction boundaries | `PARTIALLY IMPLEMENTED` | Several transactional mutations; audit is non-atomic and grant/campaign/deletion terminal-state invariants incomplete |
| Referential integrity | `PARTIALLY IMPLEMENTED` | FKs good; deletion leaves active farm/subscription graph and no retention policy |
| Soft deletion strategy | `MISSING` | User anonymization exists; no farm/content/billing soft delete |
| Audit history | `PARTIALLY IMPLEMENTED` | Append-only admin/audit tables and read API; no tamper-evident chain/retention |
| Data retention | `MISSING` | No retention/cleanup/partitioning policy or job |
| Migration safety | `IMPLEMENTED AND VERIFIED` | Two additive migrations; check constraints and triggers; `prisma:validate` passes; no destructive changes in AB-01 |
| Admin operations cannot expose/modify mobile data outside scope | `IMPLEMENTED BUT DEFECTIVE` | Support self-grant allows cross-tenant inspection; other Admin routes permission-gated |

## 9. Target Data Architecture (No Schema Change in AB-01)

Priority schema work after approval:

1. **Billing domain:** add subscription payment/invoice/refund/reconciliation/event records linked to `Subscription` and `Farm`; preserve existing `Payment` as farm-sale payment. Use Decimal and explicit currency.
2. **Support grants:** add request/approval/revocation state and independent actor fields on `SupportAccessGrant` (or a request table if workflow requires it), with ticket-farm validation and expiry/revocation constraints.
3. **Account lifecycle:** define deletion execution semantics for farm ownership, memberships, subscriptions, and PII retention; enforce allowed status transitions.
4. **Content/notification lifecycle:** add version/review state, template, schedule, recipient/delivery/attempt records only where needed; avoid duplicating existing `Notification` and `Announcement`.
5. **Operations:** add job/heartbeat/error models or integrate an external job/error system; add retention/partitioning for request metrics and idempotency records.
6. **Audit hardening:** add hash chain/checkpoint and immutable export; keep append-only trigger; restrict DB roles.
7. **RLS evaluation:** apply to tenant-owned tables only with a tested session-context design.

All migrations must be forward-only, reviewed, backed up, and verified with PGlite tests plus a staging migration rehearsal. No schema change is made in this audit phase.


