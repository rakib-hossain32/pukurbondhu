# PukurBondhu Admin Console - AB-11 Database Optimization, Integrity and Tenant Security

**Phase:** AB-11 (Database Optimization, Integrity and Tenant Security)

**Date:** 2026-12-19

**Scope:** Prisma schema indexes, forward-only migration `0010_ab11_database_integrity_retention`, database constraints, tenant-consistency triggers, append-only truncate protection, bounded retention service, exact monetary arithmetic in mobile financial paths
**Status:** Implemented and verified. AB-12 was not started.

## 1. Executive Summary

AB-11 hardens the existing PostgreSQL schema and Prisma data-access layer without rewriting the modular monolith, changing mobile or admin API contracts, or introducing a new service.

- **Forward-only migration:** `0010_ab11_database_integrity_retention` is additive. Migrations `0001` through `0009` were not edited. No table, column, enum, or FK was dropped or rewritten.
- **Index coverage:** 16 additive B-tree indexes were added for measured repository lookup, ordering, retention, and monitoring patterns, plus one migration-managed partial unique index for one active culture cycle per pond.
- **Business invariants:** a partial unique index enforces at most one `ACTIVE` culture cycle per pond, and a non-negative check constraint rejects negative subscription prices on new writes.
- **Tenant defense in depth:** 21 `BEFORE INSERT/UPDATE` triggers validate cross-table farm consistency across mobile farm records and platform billing records. Application-layer authorization remains the primary control.
- **Append-only protection:** existing row-level `UPDATE`/`DELETE` triggers were extended with statement-level `BEFORE TRUNCATE` guards for six immutable ledgers.
- **Retention:** a policy-driven, batch-bounded, dry-run-by-default retention service covers five operational tables only. It has no HTTP endpoint and no automatic scheduler.
- **Financial precision:** mobile financial calculations were moved to exact minor-unit arithmetic with decimal-string persistence; the financial report aggregates in SQL and uses the farm's persisted currency rather than a hardcoded BDT.
- **RLS decision:** PostgreSQL Row-Level Security was evaluated and deliberately deferred because the current shared `pg.Pool` connection model does not propagate per-request tenant context. Enabling RLS now would be unsafe or ineffective.

## 2. Schema Findings

The audit covered every Prisma model, relation, index, migration, repository query pattern, transaction boundary, and financial Decimal field.

| Area | Finding | AB-11 action |
|---|---|---|
| Lookup and FK indexes | Several frequently queried foreign keys and composite filters lacked supporting indexes (`member_pond_scope.pondId`, fish-transfer cycle lookups, notification campaign/user lookups, audit correlation filters, invoice/refund farm history, session/OTP expiry) | Added 16 additive indexes in schema and migration `0010` |
| Active culture cycle invariant | Application code checked for an active cycle before insert, but concurrent requests could create two active cycles for one pond | Added partial unique index `culture_cycles_one_active_per_pond_key` and `P2002` handling in the culture-cycle service |
| Subscription price bounds | Negative `monthlyPriceBdt` was not rejected by the database | Added `subscriptions_monthly_price_nonneg` check constraint as `NOT VALID` to avoid a blocking legacy scan |
| Cross-table tenant integrity | Tenant ownership was enforced in services, but a direct SQL write or service defect could create cross-farm references | Added 21 tenant-consistency triggers across farm and billing tables |
| Audit truncation | Row-level triggers blocked `UPDATE`/`DELETE` on immutable ledgers, but `TRUNCATE` was not blocked | Added statement-level `BEFORE TRUNCATE` guards for six ledgers |
| Operational table growth | `otp_challenges`, `user_sessions`, `admin_sessions`, `idempotency_records`, and `api_request_metric_logs` had no policy-driven cleanup path | Added bounded retention policy, repository, and service |
| Financial Decimal handling | Several mobile paths converted Decimal values to JavaScript numbers before arithmetic, risking binary floating-point drift | Added BigInt minor-unit arithmetic and decimal-string persistence for affected mobile financial paths |
| Report currency | Financial summary returned a hardcoded currency | Report now reads `farms.currency` from the persisted farm row |
| RLS | No RLS policies and no per-request tenant session context exist | Documented deferral and prerequisites in section 5 |

### 2.1 Existing constraints preserved

Migration `0001` baseline FKs, unique constraints, and indexes remain unchanged. Existing integrity constraints from `0002`, `0004`, `0006`, `0007`, and `0009` remain in force. AB-11 adds no duplicate tenant tables and does not reuse farm sales `Payment` records for platform billing.

## 3. Migration Inventory and SQL Review

### 3.1 Migration history

| Migration | Purpose | AB-11 status |
|---|---|---|
| `0001_pukurbondhu_ecosystem` | Baseline mobile + admin schema | Unchanged |
| `0002_security_check_constraints_and_immutable_audit` | Financial/config checks and append-only audit triggers | Unchanged |
| `0003_ab03_admin_auth_hardening` | Admin MFA/step-up session columns | Unchanged |
| `0004_ab04_platform_rbac` | Support-grant lifecycle and separation constraints | Unchanged |
| `0005_ab05_analytics_indexes` | Analytics indexes | Unchanged |
| `0006_ab07_billing_domain` | Platform billing tables and immutable billing ledgers | Unchanged |
| `0007_ab06_user_farm_lifecycle` | Append-only platform verification records | Unchanged |
| `0008_ab09_support_monitoring_indexes` | Support and monitoring indexes | Unchanged |
| `0009_ab08_content_governance_notifications` | Content lifecycle, revisions, notification deliveries | Unchanged |
| `0010_ab11_database_integrity_retention` | AB-11 indexes, invariant constraints, tenant triggers, truncate guards | New, forward-only |

### 3.2 Contents of `0010_ab11_database_integrity_retention`

1. **16 additive B-tree indexes** matching the Prisma schema declarations.
2. **Partial unique index** `culture_cycles_one_active_per_pond_key` on `culture_cycles("pondId") WHERE "status" = 'ACTIVE'`.
3. **Check constraint** `subscriptions_monthly_price_nonneg` on `subscriptions("monthlyPriceBdt" >= 0)` with `NOT VALID`.
4. **Farm-domain tenant triggers** for `member_pond_scope`, `culture_cycles`, `stocking_events`, `fish_transfers`, `feed_logs`, `water_quality_logs`, `mortality_logs`, `growth_samples`, `expenses`, `harvests`, `sales`, `payments`, `tasks`, `approvals`, and `support_access_grants`.
5. **Billing-domain tenant triggers** for `subscription_events`, `billing_periods`, `invoices`, `payment_attempts`, `billing_payments`, and `refund_requests`.
6. **Truncate guards** for `admin_audit_logs`, `audit_events`, `subscription_events`, `billing_payments`, `platform_verification_records`, and `content_revisions`.

The migration contains **no `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `DROP`, or column rewrite**. Trigger functions use `to_jsonb(NEW)` and explicit UUID casts so they work on PostgreSQL and PGlite.

### 3.3 SQL review findings

- The trigger functions are `BEFORE INSERT OR UPDATE` only; they do not block legitimate deletes or cascades.
- The partial unique index covers only `ACTIVE` cycles, so closed cycles remain unbounded.
- The check constraint is `NOT VALID` intentionally. New invalid subscription prices are rejected immediately, while existing rows are left for a separately approved remediation step.
- `CREATE UNIQUE INDEX` is fail-safe: if legacy duplicate active cycles exist, migration `0010` aborts without modifying data. Duplicate remediation must be approved before deployment.
- Tenant triggers are defense in depth and do not replace service authorization. They validate ownership consistency, not actor permission or business state transitions.
- `BEFORE TRUNCATE` triggers use the same append-only error contract as the existing row-level triggers and do not claim WORM, hash-chain, or tamper-evident storage.

### 3.4 Preflight and post-deploy verification

Run these checks against a production copy before deployment:

```sql
SELECT "pondId", COUNT(*) AS active_count
FROM "culture_cycles"
WHERE "status" = 'ACTIVE'
GROUP BY "pondId"
HAVING COUNT(*) > 1;

SELECT COUNT(*) AS negative_subscription_prices
FROM "subscriptions"
WHERE "monthlyPriceBdt" < 0;

SELECT COUNT(*) AS cross_farm_cycles
FROM "culture_cycles" c
JOIN "ponds" p ON p."id" = c."pondId"
WHERE p."farmId" <> c."farmId";

SELECT COUNT(*) AS cross_farm_payments
FROM "payments" pay
JOIN "sales" s ON s."id" = pay."saleId"
WHERE s."farmId" <> pay."farmId";

SELECT COUNT(*) AS cross_farm_invoices
FROM "invoices" i
JOIN "subscriptions" s ON s."id" = i."subscriptionId"
WHERE s."farmId" <> i."farmId";
```

Deployment sequence:

1. Take a verified PostgreSQL backup and confirm restore capability.
2. Rehearse migration `0010` on staging with a production-like data snapshot.
3. Resolve any duplicate active cycles or negative subscription prices through an approved remediation process.
4. Run `npm run prisma:validate` and `npm run prisma:generate`.
5. Apply the forward-only migration with `npm run prisma:migrate:deploy`.
6. Run post-deploy integrity checks and `tests/01`, `tests/11`, and `tests/17`.
7. No new RBAC permission is introduced by AB-11; `npm run db:seed` remains safe to re-run.

Rollback/recovery: restore the verified pre-deployment backup or ship a reviewed forward migration. Do not edit an already-applied migration and do not use a destructive database reset.

## 4. Index and Query Analysis

The 16 additive indexes were selected from repository query patterns and existing dashboard/monitoring read paths. `tests/17-ab11-database-integrity-retention.test.ts` verifies every AB-11 index exists and appears in a PostgreSQL `EXPLAIN` plan with sequential scans disabled.

| Index | Query pattern supported | Verification |
|---|---|---|
| `farm_members_phone_inviteStatus_userId_idx` | Phone/invite/user membership lookup | `EXPLAIN` uses index |
| `member_pond_scope_pondId_idx` | Pond-scoped member authorization checks | `EXPLAIN` uses index |
| `fish_transfers_fromCycleId_idx` | Outgoing cycle transfer aggregation | `EXPLAIN` uses index |
| `fish_transfers_toCycleId_idx` | Incoming cycle transfer aggregation | `EXPLAIN` uses index |
| `notifications_campaignId_userId_idx` | Campaign notification recipient lookup | `EXPLAIN` uses index |
| `audit_events_farmId_createdAt_idx` | Farm audit history in a bounded time window | `EXPLAIN` uses index |
| `subscriptions_updatedAt_idx` | Recently updated subscription listing | `EXPLAIN` uses index |
| `admin_accounts_createdAt_idx` | Newest-first staff account listing | `EXPLAIN` uses index |
| `admin_audit_logs_requestId_idx` | Request-correlated audit lookup | `EXPLAIN` uses index |
| `admin_audit_logs_result_createdAt_idx` | Failed/successful audit events by time window | `EXPLAIN` uses index |
| `notification_deliveries_channel_status_nextAttemptAt_idx` | Retry queue scan by channel/status/next attempt | `EXPLAIN` uses index |
| `invoices_farmId_createdAt_idx` | Farm billing history newest-first | `EXPLAIN` uses index |
| `refund_requests_farmId_createdAt_idx` | Farm refund history newest-first | `EXPLAIN` uses index |
| `user_sessions_expiresAt_idx` | Expired-session retention scan | `EXPLAIN` uses index |
| `admin_sessions_expiresAt_idx` | Expired admin-session retention scan | `EXPLAIN` uses index |
| `otp_challenges_expiresAt_idx` | Expired OTP retention scan | `EXPLAIN` uses index |
| `culture_cycles_one_active_per_pond_key` | Active-cycle uniqueness and active-cycle lookup | Partial unique index; `EXPLAIN` uses index |

### 4.1 Query-plan interpretation

- PGlite plans are verified with `SET enable_seqscan = off` to prove the optimizer can select each index deterministically on a small test database. This is a correctness/availability test, not a production cost benchmark.
- Before production rollout, run `EXPLAIN (ANALYZE, BUFFERS)` on staging for the representative queries and confirm index usage under realistic row counts and statistics.
- No unbounded table scan was added to application code. Retention queries use `ORDER BY ... LIMIT` batches and are bounded to 1-1000 rows per table per run.
- Existing indexes from migrations `0001`, `0005`, `0008`, and `0009` remain in place; AB-11 did not remove or replace them.

## 5. Tenant Isolation and RLS Evaluation

### 5.1 Defense in depth

Application-layer guards remain the primary authorization control. AB-11 adds database-side consistency checks so that a buggy service or direct SQL write cannot silently attach a farm record to another farm's pond, cycle, sale, ticket, subscription, invoice, payment, or refund.

| Domain | Triggered tables | Consistency rule |
|---|---|---|
| Farm records | `member_pond_scope`, `culture_cycles`, `stocking_events`, `fish_transfers`, `feed_logs`, `water_quality_logs`, `mortality_logs`, `growth_samples`, `expenses`, `harvests`, `sales`, `payments`, `tasks`, `approvals`, `support_access_grants` | Referenced ponds, cycles, members, harvests, sales, and support tickets must belong to the row's farm |
| Billing records | `subscription_events`, `billing_periods`, `invoices`, `payment_attempts`, `billing_payments`, `refund_requests` | Subscription, invoice, billing period, payment attempt, and billing payment references must agree on farm and subscription |

Trigger failures raise SQLSTATE `23514` with a `Tenant consistency violation on <table>` message. Valid same-farm writes continue to succeed. Transaction tests confirm that a trigger rejection rolls back earlier writes in the same transaction.

### 5.2 Limitations

- Triggers validate new and updated rows. They do not retroactively repair or reject legacy rows; preflight queries in section 3.4 cover the highest-risk invariants.
- Triggers validate tenant ownership relationships, not actor membership or business state transitions. Service-level authorization and RBAC remain required.
- Polymorphic references (for example, attachment `ownerEntityId`) and global platform entities cannot be validated by simple FK or tenant triggers without additional domain rules.

### 5.3 PostgreSQL RLS evaluation

**Decision:** Do not introduce RLS in AB-11.

The current Prisma client uses `@prisma/adapter-pg` over a shared `pg.Pool` (`backend/src/database/prisma-client.ts`). There is no request-scoped tenant session variable, no `SET LOCAL app.current_farm_id` transaction wrapper, and no dedicated non-bypass database role. With this connection model:

- RLS policies would either see no tenant context and reject legitimate queries, or require a bypass role that defeats the protection.
- Pooled connections can retain session state if tenant context is set with `SET` instead of transaction-scoped `SET LOCAL`, creating a cross-tenant leakage risk.
- Admin/support cross-tenant reads would need explicit break-glass policies and test coverage before rollout.

RLS remains a valid future defense-in-depth option after the following prerequisites are implemented and approved: request-scoped tenant context propagation through transactions, a dedicated least-privilege database role without `BYPASSRLS`, explicit policies for mobile and admin/support flows, and pool/session-reset verification under concurrency.

## 6. Financial Precision and Integrity

- Monetary columns remain PostgreSQL `DECIMAL` / Prisma `Decimal` with their existing scales. No column type or API field was renamed.
- Mobile financial paths (`payments`, `sales`, `inventory`, `feed`, `harvest`, `stocking`, and `reports`) now perform arithmetic in integer minor units using `BigInt`, then persist decimal strings. This removes binary floating-point drift such as `0.1 + 0.2`.
- `reportsRepository.fetchFarmFinancialAggregate` aggregates in SQL (`SUM`) and casts results to text. `ReportsService` converts the text to minor units, calculates operating expenses and profit exactly, and converts to numbers only at the response boundary.
- The financial summary returns `farms.currency`; it does not hardcode `BDT`.
- `subscriptions_monthly_price_nonneg` blocks new negative prices. Existing negative rows, if any, must be remediated separately before validating the constraint.
- The mobile API response DTO still returns JavaScript numbers for backward compatibility. Exact arithmetic is performed before conversion; values whose minor-unit representation exceeds `Number.MAX_SAFE_INTEGER` are outside the safe range of the existing JSON contract and would require an approved contract change.
- Farm sales `Payment` remains separate from platform billing `BillingPayment`. AB-11 does not map or reuse farm payments as platform revenue.

### 6.1 Transaction and concurrency posture

AB-11 does not change the global PostgreSQL isolation level or alter existing mobile/admin transaction boundaries, preserving current behavior. Concurrency-sensitive invariants are enforced at the database boundary: the partial unique index closes the active-cycle race, existing conditional version updates continue to protect sale/payment mutations, and tenant triggers run inside the caller's transaction so a violation rolls back the entire unit of work. Retention uses short bounded statements rather than one long transaction, avoiding lock accumulation while keeping each batch atomic. Transaction rollback and preservation are verified in `tests/17`.

## 7. Data Retention Plan

Retention is policy-driven, conservative, and limited to five operational tables. No audit, financial, billing, verification, or content-revision ledger is eligible for deletion.

| Table | Environment variable | Default | Eligibility predicate | Preservation rule |
|---|---|---:|---|---|
| `otp_challenges` | `RETENTION_OTP_CHALLENGE_DAYS` | 7 days | `expiresAt < cutoff OR (consumedAt IS NOT NULL AND consumedAt < cutoff)` | Unexpired, unconsumed challenges are preserved |
| `user_sessions` | `RETENTION_USER_SESSION_DAYS` | 30 days | `(expiresAt < cutoff OR revokedAt < cutoff) AND NOT (revokedAt IS NULL AND expiresAt > now)` | Active non-revoked sessions are preserved |
| `admin_sessions` | `RETENTION_ADMIN_SESSION_DAYS` | 30 days | Same as `user_sessions` | Active non-revoked admin sessions are preserved |
| `idempotency_records` | `RETENTION_IDEMPOTENCY_DAYS` | 30 days | `createdAt < cutoff` | Recent replay records are preserved |
| `api_request_metric_logs` | `RETENTION_API_METRIC_DAYS` | 30 days | `createdAt < cutoff` | Recent monitoring samples are preserved |

### 7.1 Safety controls

- All retention durations are validated to integers between `1` and `3650` days in `src/config/env.ts` and `createRetentionPolicy`.
- `RetentionService.run()` defaults to `dryRun: true`; no row is deleted unless `dryRun: false` is explicitly passed.
- Batch size defaults to `500` and is bounded to `1-1000`. Each table is processed with `ORDER BY ... LIMIT` and a single bounded delete statement per run.
- Active sessions are explicitly excluded even if their `createdAt` is old. Revoked sessions become eligible after the retention period measured from `revokedAt`.
- No HTTP endpoint and no automatic scheduler were added. A retention job must be invoked by an approved operational process.
- Idempotency retention must remain longer than the maximum supported client retry window.
- Count and delete are separate statements; concurrent writes can change the eligible count between statements, but every delete re-evaluates the eligibility predicate.

### 7.2 Operator runbook

1. Take a verified backup before any non-dry-run cleanup.
2. Run the service with default options (`dryRun: true`) and review `eligibleCount` for each table.
3. Confirm the configured retention durations match the approved policy.
4. Execute with `dryRun: false` and an explicit batch size no larger than `1000`.
5. Re-run the dry run to confirm remaining eligible counts, then inspect database health and audit logs.

Example invocation from an approved operational job:

```ts
import { retentionService } from "./src/database/retention/retention.service.js";

const preview = await retentionService.run();
console.log(JSON.stringify(preview, null, 2));
```

Protected tables explicitly excluded from retention: `admin_audit_logs`, `audit_events`, `subscription_events`, `billing_payments`, `platform_verification_records`, `content_revisions`, and all other financial, billing, support, and audit records.

## 8. Tests and Verification

### 8.1 Commands executed

| Command | Result |
|---|---|
| `npm run prisma:generate` | Passed |
| `npm run prisma:validate` | Passed |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm run build` | Passed |
| `npm test` | 27 test files passed, 122 tests passed |
| `git diff --check` | Passed (only Git LF-to-CRLF warning) |

### 8.2 AB-11 regression coverage

`backend/tests/17-ab11-database-integrity-retention.test.ts` contains 9 tests:

1. Migration `0010` applies cleanly and installs all additive indexes, the subscription check constraint, tenant triggers, and truncate guards.
2. All 17 AB-11 indexes appear in PostgreSQL `EXPLAIN` plans for their representative queries.
3. One active culture cycle per pond is enforced while multiple closed cycles remain allowed; negative subscription prices are rejected.
4. Concurrent active-cycle creates resolve to one success and one rejection, leaving one active cycle.
5. Cross-farm references are rejected across farm and billing domains while valid same-farm writes succeed.
6. Append-only ledgers reject `UPDATE`, `DELETE`, and `TRUNCATE`.
7. Retention dry-run performs no deletion; bounded execution deletes only old eligible rows, preserves recent/active rows, and leaves protected ledgers untouched.
8. A tenant-trigger rejection rolls back earlier writes in the same Prisma transaction.
9. The farm financial summary uses the persisted farm currency and exact database-side aggregation with decimal precision.

Existing mobile and admin contract suites remain green. `tests/11-ab05-admin-analytics.test.ts` had an invalid fixture where a cycle referenced a pond from another farm; the fixture now uses the correct pond, matching the new tenant invariant without weakening production behavior.

## 9. Changed Files

AB-11-specific files:

- Schema and migration:
  - `backend/prisma/schema.prisma`
  - `backend/prisma/migrations/0010_ab11_database_integrity_retention/migration.sql`
- Configuration and retention:
  - `backend/src/config/env.ts`
  - `backend/src/database/retention/retention-policy.ts`
  - `backend/src/database/retention/retention.repository.ts`
  - `backend/src/database/retention/retention.service.ts`
- Monetary precision and invariants:
  - `backend/src/common/domain/money.ts`
  - `backend/src/modules/culture-cycles/services/culture-cycles.service.ts`
  - `backend/src/modules/payments/repositories/payments.repository.ts`
  - `backend/src/modules/payments/services/payments.service.ts`
  - `backend/src/modules/reports/dto/reports.dto.ts`
  - `backend/src/modules/reports/repositories/reports.repository.ts`
  - `backend/src/modules/reports/services/reports.service.ts`
  - `backend/src/modules/sales/repositories/sales.repository.ts`
  - `backend/src/modules/sales/services/sales.service.ts`
  - `backend/src/modules/inventory/repositories/inventory.repository.ts`
  - `backend/src/modules/inventory/services/inventory.service.ts`
  - `backend/src/modules/feed/repositories/feed.repository.ts`
  - `backend/src/modules/feed/services/feed.service.ts`
  - `backend/src/modules/harvest/repositories/harvest.repository.ts`
  - `backend/src/modules/harvest/services/harvest.service.ts`
  - `backend/src/modules/stocking/repositories/stocking.repository.ts`
  - `backend/src/modules/stocking/services/stocking.service.ts`
- Tests:
  - `backend/tests/01-database-and-immutability.test.ts`
  - `backend/tests/11-ab05-admin-analytics.test.ts`
  - `backend/tests/17-ab11-database-integrity-retention.test.ts`
- Documentation:
  - `docs/implementation/admin-console/AB-11_DATABASE_OPTIMIZATION_INTEGRITY_TENANT_SECURITY_REPORT.md`
  - `docs/implementation/admin-console/ADMIN_DATABASE_MIGRATIONS.md`

Concurrent AB-08 and AB-10 workspace changes were preserved and were not part of the AB-11 implementation.

## 10. Unresolved Issues and Risks

- **RLS is deferred:** it requires request-scoped tenant context propagation and a non-bypass database role before it can be enabled safely.
- **Legacy data validation:** triggers validate new and updated rows only. Existing cross-farm rows and negative subscription prices require preflight queries and an approved remediation plan.
- **Partial unique index preflight:** if production contains duplicate `ACTIVE` cycles for one pond, migration `0010` will abort. This is fail-safe but requires duplicate remediation before deployment.
- **Check constraint remains `NOT VALID`:** after legacy negative subscription prices are remediated, a future forward migration should validate the constraint.
- **No production rehearsal in this environment:** PGlite verifies PostgreSQL-compatible migration behavior, but a staging rehearsal with production-like data and `EXPLAIN (ANALYZE, BUFFERS)` remains required.
- **No scheduled retention job:** the service is implemented and tested but intentionally not wired to an HTTP endpoint or background scheduler.
- **No WORM/tamper-evidence claim:** append-only triggers are database guards, not immutable storage; a database owner can disable triggers.
- **Existing JSON number contract:** mobile financial DTOs still return JavaScript numbers for compatibility; exact arithmetic is used internally, but extreme values beyond `Number.MAX_SAFE_INTEGER` minor units would require an approved contract change.
- **Trigger scope:** tenant triggers cover the core farm and billing ownership chains. Polymorphic references and global platform entities remain application-validated.

## 11. AB-12 Readiness Assessment

**Status:** Ready to begin AB-12 after approval.

AB-11 delivers the database prerequisites needed for the next phase:

- Additive, forward-only migration with reviewed SQL and PGlite compatibility.
- Measured query-pattern indexes and verified `EXPLAIN` index usage.
- Database-enforced active-cycle and subscription-price invariants.
- Cross-tenant integrity triggers and transaction rollback verification.
- Append-only truncate protection for immutable ledgers.
- Exact monetary arithmetic and SQL-side financial aggregation.
- Dry-run-first, bounded retention infrastructure with documented policy and operator runbook.
- Full regression suite passing: 27 files, 122 tests.

Recommended AB-12 preconditions: perform the staging rehearsal and preflight data checks, decide whether to operationalize retention via an approved scheduler/CLI, and keep RLS deferred until tenant-context propagation is designed and tested. AB-12 was not started automatically.
