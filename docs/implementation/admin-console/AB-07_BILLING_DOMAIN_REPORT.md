# PukurBondhu Admin Console - AB-07 Platform Subscription and Billing Domain

**Phase:** AB-07 (Platform Subscription and Billing Domain)
**Date:** 2026-12-19
**Scope:** `/api/v1/admin/billing/*`, subscription event history, plan catalog and pricing history, billing periods, invoices, payment attempts, verified billing payments, refunds, reconciliation events
**Status:** Implemented and verified. AB-06 was not started. AB-08 was not started.

## 1. Executive Summary

AB-07 adds a platform subscription and billing domain without reusing or modifying the existing farm-sale `Payment` model. The new domain is a forward-only, additive modular monolith module under `backend/src/modules/admin/billing`.

Key outcomes:

- Platform billing is separated from mobile farm sales. `billing_payments`, `invoices`, `billing_periods`, `refund_requests`, and `billing_provider_events` are new platform-only tables. The existing `payments` table remains farm-sale data and is never referenced as platform revenue.
- All monetary values use PostgreSQL `DECIMAL(14,2)` / Prisma `Decimal`, with BigInt minor-unit arithmetic in JavaScript and canonical 2-decimal strings at the API boundary. No unsafe floating-point arithmetic is used for money.
- Subscription currency is anchored on `subscriptions.currency`, backfilled from `farms.currency`. Billing records carry their own currency and reject mismatches.
- Plan catalog and effective-dated pricing history are implemented in `billing_plans` and `billing_plan_prices`. The migration seeds the five existing plan codes with empty entitlements and no invented prices.
- Subscription lifecycle history is append-only in `subscription_events`; existing subscriptions are backfilled with an `INITIALIZED` event and new farms create the same event in their creation transaction.
- Invoices, billing periods, payment attempts, verified payments, refunds, and provider reconciliation events are implemented with transaction boundaries, row locks, idempotency, and audit logging.
- Refund requests use four-eyes separation: the requester cannot review or execute the request. Sensitive mutations require recent admin step-up and granular billing permissions.
- The billing module exposes 22 routes under `/api/v1/admin/billing`, all authenticated, permission-gated, and using the existing admin error/request-correlation conventions.
- No live payment provider is connected. Provider references and evidence are recorded manual evidence only.

## 2. Existing vs Missing Domain Assessment

### 2.1 Entities that already existed

| Existing entity | Finding | AB-07 decision |
|---|---|---|
| `Subscription` | Existing per-farm subscription with `plan`, `status`, `monthlyPriceBdt`, `startAt`, `endAt`, `storeProvider`, `storeProductId` | Preserved and extended with `currency`; billing reads/writes use the existing subscription as the account anchor |
| `SubscriptionPlan` enum | Fixed values `FREE`, `TRIAL`, `STANDARD`, `PRO`, `TEAM` | Reused as the plan code domain; no new plan codes invented |
| `Farm` | Existing currency, owner, and operational data | Used as the tenant anchor for invoices and billing records |
| `Payment` | Existing farm-sale payment record with farm-sale semantics | Explicitly **not reused** for platform billing. No billing FK points to `Payment` |
| `AdminAuditLog` | Existing append-only audit ledger | Reused for every privileged billing mutation |
| `IdempotencyRecord` | Existing transaction-scoped idempotency store | Reused by all billing mutation services |
| Admin auth, MFA, step-up, RBAC | Existing AB-03/AB-04 infrastructure | Reused for billing permissions, step-up, and actor identity |

### 2.2 Entities that were missing and are now implemented

| New entity | Purpose |
|---|---|
| `BillingPlan` | Catalog metadata for the fixed plan codes: name, description, active flag, entitlements |
| `BillingPlanPrice` | Effective-dated price history by plan, currency, billing interval, and `effectiveFrom` |
| `SubscriptionEvent` | Append-only subscription lifecycle and plan/status/price history |
| `BillingPeriod` | Billing period window for a subscription with amount due and lifecycle status |
| `Invoice` | Platform subscription invoice with currency, total, paid, refunded, due, paid, and voided state |
| `PaymentAttempt` | Attempt lifecycle (`INITIATED -> PENDING -> SUCCEEDED/FAILED/CANCELED`) and failure metadata |
| `BillingPayment` | Verified, append-only platform payment ledger row with provider transaction and evidence |
| `RefundRequest` | Refund request, independent review, execution evidence, and provider refund reference |
| `BillingProviderEvent` | Imported provider event evidence, canonical payload hash, reconciliation state, and match target |

## 3. Domain Model

```mermaid
erDiagram
  Farm ||--|| Subscription : has
  Farm ||--o{ SubscriptionEvent : records
  Subscription ||--o{ SubscriptionEvent : history
  SubscriptionPlan ||--|| BillingPlan : catalog_code
  SubscriptionPlan ||--o{ Subscription : current_plan
  BillingPlan ||--o{ BillingPlanPrice : pricing_history
  Subscription ||--o{ BillingPeriod : periods
  Subscription ||--o{ Invoice : bills
  BillingPeriod ||--o| Invoice : invoices
  Invoice ||--o{ PaymentAttempt : attempts
  Invoice ||--o{ BillingPayment : verified_payments
  PaymentAttempt ||--o| BillingPayment : settles
  Invoice ||--o{ RefundRequest : refunded_by
  BillingPayment ||--o{ RefundRequest : refunds
  BillingProviderEvent }o--o| BillingPayment : matches
  BillingProviderEvent }o--o| RefundRequest : matches
  BillingProviderEvent }o--o| PaymentAttempt : matches
```

`SubscriptionPlan` is a database enum, not a duplicate table. `BillingPlan.code` and `Subscription.plan` both use that enum. Adding a new plan code requires an explicit enum migration.

## 4. Module Architecture and Dependency Boundaries

```mermaid
flowchart LR
  HTTP[Admin HTTP request] --> ROUTES[billing.routes]
  ROUTES --> GUARDS[Admin auth + permission + step-up]
  GUARDS --> VALIDATION[Zod body/query validation]
  VALIDATION --> CONTROLLERS[Thin controllers]
  CONTROLLERS --> SERVICES[Billing application services]
  SERVICES --> IDEM[runWithIdempotency]
  SERVICES --> AUDIT[writeAdminAuditLog]
  SERVICES --> DOMAIN[money + currency domain helpers]
  SERVICES --> REPOS[Billing repositories]
  REPOS --> PRISMA[Prisma transaction / PostgreSQL]
  AUDIT --> PRISMA
  IDEM --> PRISMA
```

### 4.1 Before and after structure

| Area | Before AB-07 | After AB-07 |
|---|---|---|
| Admin subscription module | Read/update subscriptions; no billing ledger or event history | Adds active-plan validation, append-only event history, permission-gated billing summary, and currency-aware responses |
| Platform billing module | Did not exist | New `modules/admin/billing` with plans, invoices, payments, refunds, and reconciliation |
| Plan data | `SubscriptionPlan` enum and `Subscription.monthlyPriceBdt` only | Adds catalog metadata and effective-dated price history without inventing prices |
| Payments | Farm-sale `Payment` only | Separate platform `BillingPayment` ledger; farm-sale `Payment` is untouched |
| Refunds | No platform refund workflow | Request, independent review, execution evidence, over-refund protection, and audit |
| Reconciliation | No provider-event import or match state | Import, payload-hash duplicate handling, match/mismatch/ignore resolution |
| Subscription history | No platform event ledger | Append-only `SubscriptionEvent`, backfilled for existing subscriptions |

### 4.2 Dependency analysis

- Controllers depend only on validation types and application services. They do not call Prisma or repositories directly.
- Services own business decisions, transaction boundaries, locking order, idempotency, and audit writes.
- Repositories own Prisma queries and raw `FOR UPDATE` locks. They do not contain business policy.
- `modules/admin/billing` does not import `modules/admin/subscriptions` services. Billing repositories query the `Subscription` table through Prisma, avoiding a cross-module service cycle.
- `modules/admin/subscriptions` reads `billing_plans` for plan-catalog validation and reads billing tables for the permission-gated subscription billing summary. It does not mutate billing ledgers.
- `modules/farms` writes the initial trial subscription and its `INITIALIZED` subscription event in the same transaction as farm creation.
- Mobile APIs are not modified. The only mobile-side change is internal creation of subscription currency and an initial subscription event; the existing farm response contract is unchanged.
- Shared dependencies are limited to `common/domain/money.ts`, `common/domain/currency.ts`, `common/errors/app-error.ts`, `common/audit/admin-audit-writer.ts`, and `database/transactions/idempotency.ts`.

## 5. Financial Invariants and Precision Rules

### 5.1 Money semantics

| Value | Definition | Source | Not to be confused with |
|---|---|---|---|
| Plan price | Contracted catalog price for a plan/currency/interval effective from a date | `billing_plan_prices.amount` | Collected or recognized revenue |
| Period amount due | Amount assigned to a billing period | `billing_periods.amountDue` | Verified payment |
| Invoice total | Amount billed on an invoice | `invoices.totalAmount` | Cash collected |
| Invoice amount paid | Cumulative verified payments applied to the invoice | `invoices.amountPaid` | Payment attempts or provider claims |
| Outstanding amount | `totalAmount - amountPaid` | Derived from invoice | Refunded amount |
| Verified collected payment | Append-only verified payment ledger row | `billing_payments.amount` | Farm-sale `Payment` |
| Executed refund | Refund with execution evidence and provider reference | `refund_requests.amount` where `status = EXECUTED` | Pending/approved refund requests |
| Net collected | `SUM(billing_payments.amount) - SUM(executed refund_requests.amount)` | Derived | Recognized revenue |
| Recognized revenue | Not modeled in AB-07; requires an approved accounting policy | Not available | Contracted MRR, collections, or refunds |

### 5.2 Precision

- Database columns are `DECIMAL(14,2)` for all billing money fields.
- TypeScript converts database decimals to canonical strings and performs arithmetic in `BigInt` minor units (`common/domain/money.ts`).
- API responses expose 2-decimal strings for all billing money fields.
- Input money is validated as a non-negative decimal with at most two fractional digits and normalized to two decimals.
- No billing calculation uses binary floating-point arithmetic.

### 5.3 Invariants and enforcement

| Invariant | Enforcement |
|---|---|
| Subscription currency is a 3-letter uppercase code and is anchored to farm currency at creation/backfill | DB check + migration backfill + service checks |
| Invoice, payment, attempt, refund, and provider-event currencies must match their parent record | Service checks (`CURRENCY_MISMATCH`) + DB format checks |
| `amountPaid <= totalAmount`, `amountRefunded <= amountPaid`, and non-negative money | PostgreSQL CHECK constraints |
| `PAID` invoice requires `amountPaid >= totalAmount` | PostgreSQL CHECK constraint + service transition |
| One invoice per billing period | Unique `invoices.billingPeriodId` + unique period range |
| No overlapping billing periods for a subscription | Service overlap check under subscription row lock; exact range is also unique at DB level |
| One payment per payment attempt | Unique `billing_payments.paymentAttemptId` |
| One provider transaction per provider | Unique `(provider, providerTransactionId)` on `billing_payments` |
| Provider events are unique by `(provider, providerTransactionId, eventType)` | Unique index; same identity and same payload hash replays, different payload hash conflicts |
| Verified payment evidence is required | `billing_payments` DB check requires `PROVIDER_EVENT` evidence or a verifier admin; all API payments require evidence reference and verifier |
| Refund requester cannot review or execute | Service check + `refund_requests_review_separation` DB check |
| Executed refund requires execution evidence | `refund_requests_execution_evidence` DB check + service check |
| Executed refund provider reference is unique | Partial unique index on `providerRefundReference` where `status = EXECUTED` + service check |
| Refunds cannot exceed the refundable payment balance or invoice paid amount | Active-refund reservation check under payment lock; execution check under invoice lock |
| Matched provider event has exactly one target | Validation + service match check + DB `billing_provider_events_matched_reference` check |
| Billing payments and subscription events are append-only | PostgreSQL triggers reject UPDATE and DELETE |
| Farm-sale `Payment` cannot be used as platform billing | Separate tables and relationships; no billing FK to `payments` |

## 6. Subscription Lifecycle and Billing Periods

- Subscription state transitions are validated by `ALLOWED_STATUS_TRANSITIONS` in the subscriptions service.
- Every subscription update writes an append-only `SubscriptionEvent` with before/after plan, status, amount, currency, actor, reason, and metadata.
- Existing subscriptions receive an `INITIALIZED` event in migration `0006_ab07_billing_domain`.
- New farm creation creates a trial subscription with the farm currency and an `INITIALIZED` event in the same transaction.
- Billing periods are created or reused when an invoice is issued. Exact duplicate periods are rejected; overlapping periods for the same subscription are rejected.
- Invoice overdue state is materialized lazily and boundedly (up to 200 rows per list call, one row for detail). The same operation marks linked billing periods `OVERDUE`.
- A partial payment on an already-past-due invoice preserves `OVERDUE` status instead of silently clearing it.

## 7. API Contract Summary

Base path: `/api/v1/admin/billing`

All routes require `Authorization: Bearer <adminAccessToken>`. All mutations accept optional `Idempotency-Key`; responses include `requestId`. All timestamps are ISO-8601 UTC strings. All billing money values are canonical 2-decimal strings.

### 7.1 Plans

| Method and path | Permission | Step-up | Body / query | Response |
|---|---|---|---|---|
| `GET /plans` | `platform.billing.read` | No | `includeInactive=true|false` | `{ plans, requestId }` |
| `POST /plans` | `platform.plans.manage` | Yes | `{ code, name, description?, isActive?, entitlements?, reason }` | 201 `{ plan, requestId }` |
| `PATCH /plans/:code` | `platform.plans.manage` | Yes | `{ name?, description?, isActive?, entitlements?, reason }` | 200 `{ plan, requestId }` |
| `POST /plans/:code/prices` | `platform.plans.manage` | Yes | `{ currency, amount, billingInterval?, effectiveFrom, reason }` | 201 `{ price, requestId }` |

Plan codes are limited to `FREE`, `TRIAL`, `STANDARD`, `PRO`, and `TEAM`. Prices are effective-dated and unique by `(planId, currency, billingInterval, effectiveFrom)`.

### 7.2 Invoices and billing periods

| Method and path | Permission | Step-up | Body / query | Response |
|---|---|---|---|---|
| `POST /invoices` | `platform.billing.invoice.manage` | Yes | `{ farmId, periodStart, periodEnd, dueAt, amount?, currency?, reason }` | 201 `{ invoice, requestId }` |
| `GET /invoices` | `platform.billing.read` | No | `farmId?`, `status?`, `page?`, `pageSize?` | `{ invoices, total, page, pageSize, requestId }` |
| `GET /invoices/:invoiceId` | `platform.billing.read` | No | - | `{ invoice, requestId }` with billing period, farm, subscription, attempts, payments, refunds |
| `POST /invoices/:invoiceId/void` | `platform.billing.invoice.manage` | Yes | `{ reason }` | 200 `{ invoice, requestId }` |

`amount` may be omitted only when an applicable plan price exists or the legacy BDT monthly subscription price is non-zero. `currency` may be omitted and is inherited from the subscription; if supplied it must match. Period length is bounded to 366 days and `dueAt` cannot precede `periodStart`.

### 7.3 Payment attempts and verified payments

| Method and path | Permission | Step-up | Body / query | Response |
|---|---|---|---|---|
| `POST /invoices/:invoiceId/payment-attempts` | `platform.billing.payment.record` | Yes | `{ provider, providerReference?, amount?, currency?, reason }` | 201 `{ attempt, requestId }` |
| `PATCH /payment-attempts/:attemptId` | `platform.billing.payment.record` | Yes | `{ status?, providerReference?, failureCode?, failureMessage?, reason }` | 200 `{ attempt, requestId }` |
| `POST /invoices/:invoiceId/payments` | `platform.billing.payment.record` | Yes | `{ paymentAttemptId?, provider, providerTransactionId, providerReference?, amount, currency, evidenceType, evidenceReference, paidAt, reason }` | 201 `{ payment, invoice, requestId }` |
| `GET /payments` | `platform.billing.read` | No | `farmId?`, `invoiceId?`, `provider?`, `page?`, `pageSize?` | `{ payments, total, page, pageSize, requestId }` |

Attempt status transitions are `INITIATED -> PENDING/SUCCEEDED/FAILED/CANCELED`, `PENDING -> SUCCEEDED/FAILED/CANCELED`; terminal attempts are immutable. A payment referencing an attempt must match the attempt's provider, currency, and amount. A `SUCCEEDED` attempt alone does not mark an invoice paid; only a verified `BillingPayment` does.

### 7.4 Refunds

| Method and path | Permission | Step-up | Body / query | Response |
|---|---|---|---|---|
| `POST /invoices/:invoiceId/refunds` | `platform.billing.refund.request` | Yes | `{ billingPaymentId, amount, currency?, reason }` | 201 `{ refund, requestId }` |
| `GET /refunds` | `platform.billing.read` | No | `status?`, `farmId?`, `invoiceId?`, `page?`, `pageSize?` | `{ refunds, total, page, pageSize, requestId }` |
| `GET /refunds/:refundId` | `platform.billing.read` | No | - | `{ refund, requestId }` |
| `POST /refunds/:refundId/approve` | `platform.billing.refund.approve` | Yes | `{ reviewNote?, reason }` | 200 `{ refund, requestId }` |
| `POST /refunds/:refundId/reject` | `platform.billing.refund.approve` | Yes | `{ reviewNote?, reason }` | 200 `{ refund, requestId }` |
| `POST /refunds/:refundId/execute` | `platform.billing.refund.approve` | Yes | `{ providerRefundReference, reason }` | 200 `{ refund, requestId }` |

Refund lifecycle: `PENDING -> APPROVED/REJECTED`; only `APPROVED` can become `EXECUTED`. The requester cannot review or execute. Execution requires a provider refund reference; duplicate executed references are rejected.

### 7.5 Reconciliation

| Method and path | Permission | Step-up | Body / query | Response |
|---|---|---|---|---|
| `POST /reconciliation/events` | `platform.billing.reconcile` | Yes | `{ provider, providerTransactionId, eventType, providerReference?, invoiceNumber?, amount, currency, occurredAt, evidenceReference, payload, reason }` | 201 new or 200 replay `{ event, replayed, requestId }` |
| `GET /reconciliation/events` | `platform.billing.read` | No | `status?`, `provider?`, `page?`, `pageSize?` | `{ events, total, page, pageSize, requestId }` |
| `GET /reconciliation/events/:eventId` | `platform.billing.read` | No | - | `{ event, requestId }` |
| `POST /reconciliation/events/:eventId/match` | `platform.billing.reconcile` | Yes | `{ decision: MATCH|MISMATCH|IGNORE, matchedPaymentId? | matchedRefundId? | matchedAttemptId?, resolutionNote, reason }` | 200 `{ event, requestId }` |

Reconciliation never creates payments or refunds. `MATCH` requires exactly one existing target and verifies provider, transaction/reference, currency, amount, and invoice/reference consistency. `MATCHED` and `IGNORED` are terminal; `MISMATCH` can be re-resolved.

### 7.6 Relevant error codes

`PLAN_ALREADY_EXISTS`, `PLAN_PRICE_EXISTS`, `CURRENCY_MISMATCH`, `BILLING_PERIOD_ALREADY_INVOICED`, `BILLING_PERIOD_VOID`, `BILLING_PERIOD_OVERLAP`, `INVOICE_VOID`, `INVOICE_FULLY_PAID`, `INVOICE_HAS_PAYMENTS`, `INVOICE_ALREADY_VOID`, `PAYMENT_ATTEMPT_TERMINAL`, `INVALID_PAYMENT_ATTEMPT_TRANSITION`, `PAYMENT_ATTEMPT_PROVIDER_MISMATCH`, `PAYMENT_ATTEMPT_ALREADY_PAID`, `DUPLICATE_PROVIDER_TRANSACTION`, `REFUND_NOT_PENDING`, `REFUND_SELF_REVIEW`, `REFUND_NOT_APPROVED`, `REFUND_SELF_EXECUTION`, `REFUND_EXCEEDS_PAID_AMOUNT`, `DUPLICATE_PROVIDER_REFUND_REFERENCE`, `PROVIDER_EVENT_CONFLICT`, `PROVIDER_EVENT_TERMINAL`, `PROVIDER_EVENT_MISMATCH`, `STEP_UP_REQUIRED`, `FORBIDDEN`.

## 8. Security and RBAC

### 8.1 Permissions

AB-07 adds six billing mutation permissions to the existing billing read/analytics permissions:

| Permission | Capability |
|---|---|
| `platform.billing.read` (existing) | Read plans, invoices, payments, refunds, reconciliation events, and billing summary |
| `platform.billing.analytics.read` (existing) | Read financial analytics; no AB-07 analytics endpoints |
| `platform.plans.manage` | Create/update plan catalog entries and pricing history |
| `platform.billing.invoice.manage` | Create and void invoices and billing periods |
| `platform.billing.payment.record` | Record payment attempts and verified billing payments |
| `platform.billing.reconcile` | Import and resolve provider reconciliation events |
| `platform.billing.refund.request` | Request a refund |
| `platform.billing.refund.approve` | Independently approve, reject, and execute refunds |

### 8.2 Role boundaries

| Role | Billing access |
|---|---|
| `SUPER_ADMIN` | All 40 platform permissions, including all billing permissions |
| `FINANCE_ADMIN` | All billing read/mutation permissions plus subscription management and billing analytics read |
| `OPERATIONS_ADMIN` | `platform.subscriptions.read` only; no billing read or mutation |
| `SUPPORT_AGENT` | No billing permissions |
| `CONTENT_MANAGER` | No billing permissions |

All billing mutation routes require `requireRecentAdminStepUp()` in addition to permission checks. Refund approval and execution additionally enforce requester separation in the service and database constraint. Every privileged mutation writes an `AdminAuditLog` row inside the same transaction as the financial change.

Audit actions emitted: `PLAN_CREATED`, `PLAN_UPDATED`, `PLAN_PRICE_ADDED`, `INVOICE_CREATED`, `INVOICE_VOIDED`, `PAYMENT_ATTEMPT_CREATED`, `PAYMENT_ATTEMPT_UPDATED`, `PAYMENT_RECORDED`, `REFUND_REQUESTED`, `REFUND_APPROVED`, `REFUND_REJECTED`, `REFUND_EXECUTED`, `PROVIDER_EVENT_IMPORTED`, `PROVIDER_EVENT_MATCHED`, `PROVIDER_EVENT_MISMATCHED`, `PROVIDER_EVENT_IGNORED`, and `SUBSCRIPTION_UPDATED`.

## 9. Migration Plan

Migration: `backend/prisma/migrations/0006_ab07_billing_domain/migration.sql`

### 9.1 Forward-only steps

1. Add `subscriptions.currency VARCHAR(3) NOT NULL DEFAULT 'BDT'` and backfill from `farms.currency`.
2. Add currency format check and `(currency, status)` index on subscriptions.
3. Create billing enums: `BillingInterval`, `BillingPeriodStatus`, `InvoiceStatus`, `PaymentAttemptStatus`, `BillingEvidenceType`, `RefundStatus`, `ProviderEventStatus`.
4. Create `billing_plans`, `billing_plan_prices`, `subscription_events`, `billing_periods`, `invoices`, `payment_attempts`, `billing_payments`, `refund_requests`, and `billing_provider_events` with checks, unique indexes, lookup indexes, and FKs.
5. Add append-only triggers to `subscription_events` and `billing_payments` using the existing `pukurbondhu_prevent_audit_mutation()` function.
6. Seed the five plan catalog rows (`FREE`, `TRIAL`, `STANDARD`, `PRO`, `TEAM`) with empty entitlements and no prices.
7. Backfill one `INITIALIZED` `subscription_events` row for every pre-existing subscription.

### 9.2 Safety and rollback

- The migration is additive and forward-only. It does not drop, rename, or rewrite existing farm-sale payment data.
- Existing mobile and admin tables remain compatible; old application code ignores the new column and tables.
- Deployment order: take a verified backup, run `npm run prisma:migrate:deploy`, then deploy the backend build. The new backend requires `0006`.
- Application rollback can leave the additive schema in place. A full schema rollback is a controlled maintenance operation only, not an automated migration; never restore platform billing from farm-sale `Payment` rows.
- Post-migration checks: five plan rows, zero seeded prices, subscription event count at least subscription count, and trigger/check verification in `tests/01` and `tests/12`.

## 10. Operational Requirements

### 10.1 Transactions and concurrency

- Financial mutations run inside Prisma interactive transactions.
- Row locks use `SELECT ... FOR UPDATE` on the subscription, invoice, payment attempt, billing payment, refund request, or provider event as appropriate.
- Lock order is invoice -> payment attempt for payment recording, and refund -> invoice for refund execution; refund request locks the billing payment.
- Idempotency is enforced with `runWithIdempotency` for every mutation. Reusing a key with the same payload returns the stored response; reusing a key with a different payload returns `409 CONFLICT`.

### 10.2 Reconciliation runbook

1. Obtain provider settlement evidence out of band and retain it under the organization's evidence-retention policy.
2. Import the event with `POST /reconciliation/events`; duplicate identity with the same canonical payload returns `replayed: true`, while changed payload content returns `PROVIDER_EVENT_CONFLICT`.
3. Investigate `UNPROCESSED` and `MISMATCH` events. Match only against existing verified payments, executed refunds, or eligible payment attempts.
4. Resolve as `MATCH`, `MISMATCH`, or `IGNORE` with a resolution note. Do not create a provider transaction manually unless a real verified payment exists.
5. Monitor unprocessed and mismatched event counts. No provider webhook or automatic import worker is connected in AB-07.

### 10.3 Refund runbook

1. A user with `platform.billing.refund.request` requests a refund against a verified billing payment.
2. A different user with `platform.billing.refund.approve` approves or rejects it.
3. After external refund execution, a user with `platform.billing.refund.approve` records execution with the provider refund reference. The requester cannot execute it.
4. If the provider refund fails or is reversed, record the operational exception out of band; AB-07 does not implement reversal/chargeback ledgers.

### 10.4 Monitoring, retention, and backups

- Monitor overdue invoice counts, unprocessed provider events, mismatched events, pending refunds, duplicate transaction conflicts, idempotency conflicts, and billing mutation 5xx rates.
- `billing_payments` and `subscription_events` are append-only; retention and legal hold must preserve them and their audit trail.
- Evidence references must not contain secrets, full payment credentials, or unnecessary personal data.
- Backups must include all new billing tables and the new subscription currency column; restore verification should include constraint and trigger checks.
- All timestamps are stored as UTC instants. Any timezone-based reporting is an AB-08 reporting concern and must be documented there.

## 11. Test Results

Commands run from `backend/`:

| Check | Result |
|---|---|
| `npx vitest run tests/12-ab07-billing-domain.test.ts --reporter=verbose` | 8 passed (8) |
| `npm test` | 21 test files passed, 77 tests passed (42.31s) |
| `npm run prisma:generate` | Passed |
| `npm run prisma:validate` | Passed |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm run build` | Passed |

AB-07 test coverage includes:

- Migration application, plan catalog seed without invented prices, subscription currency backfill, and initial subscription event.
- Plan catalog and pricing history, RBAC denial, currency validation, step-up expiry, and audit.
- Invoice creation, idempotency replay, duplicate period rejection, overlap rejection, currency mismatch, amount derivation, overdue marking, voiding, and subscription compatibility.
- Payment attempt transitions, terminal immutability, provider/currency/amount matching, duplicate provider transaction rollback, overpayment rejection, exact precision at `999999999999.99`, and audit.
- Refund four-eyes approval, self-review/self-execution denial, over-refund bounds, duplicate provider refund reference rejection, execution evidence, and audit consistency.
- Provider event import replay/conflict, match/mismatch/ignore resolution, non-creation of payments during reconciliation, and audit.
- Database check constraints and append-only triggers for billing payments and subscription events.
- Billing RBAC boundaries, step-up enforcement, subscription field privacy, lifecycle events, and zero-data list states.

Existing mobile and admin suites continue to pass; no mobile API contract was changed.

## 12. File Inventory

### 12.1 New billing module

- `backend/src/modules/admin/billing/billing.routes.ts`
- `backend/src/modules/admin/billing/controllers/{plans,invoices,payments,refunds,reconciliation}.controller.ts`
- `backend/src/modules/admin/billing/dto/{billing-common,plans,invoices,payments,refunds,reconciliation}.dto.ts`
- `backend/src/modules/admin/billing/mappers/billing.mapper.ts`
- `backend/src/modules/admin/billing/repositories/{plans,invoices,payments,refunds,reconciliation}.repository.ts`
- `backend/src/modules/admin/billing/services/{plans,invoices,payments,refunds,reconciliation}.service.ts`
- `backend/src/modules/admin/billing/validations/{billing-shared,plans,invoices,payments,refunds,reconciliation}.validation.ts`

### 12.2 Shared domain and database

- `backend/src/common/domain/money.ts`
- `backend/src/common/domain/currency.ts`
- `backend/src/common/errors/app-error.ts` (`DomainConflictError`)
- `backend/prisma/migrations/0006_ab07_billing_domain/migration.sql`
- `backend/prisma/schema.prisma` (billing enums/models, subscription currency, relations, indexes)

### 12.3 Existing modules integrated

- `backend/src/bootstrap/routes.ts` (mounts `/api/v1/admin/billing`)
- `backend/src/modules/admin/subscriptions/` (currency-aware DTOs/mappers, event history, billing summary, active plan validation)
- `backend/src/modules/farms/repositories/farms.repository.ts` and `backend/src/modules/farms/services/farms.service.ts` (trial subscription currency + initial event)
- `backend/src/database/seed-rbac.ts` (six AB-07 billing mutation permissions; billing role boundaries)

### 12.4 Tests and documentation

- `backend/tests/12-ab07-billing-domain.test.ts`
- `backend/tests/01-database-and-immutability.test.ts` (migration list)
- `docs/implementation/admin-console/AB-07_BILLING_DOMAIN_REPORT.md`
- `docs/implementation/admin-console/ADMIN_API_CONTRACT.md`
- `docs/implementation/admin-console/ADMIN_DATABASE_MIGRATIONS.md`

## 13. Unresolved Issues and Limitations

1. **No live payment provider integration.** No credentials, webhooks, provider SDKs, or provider API calls exist. Provider transaction and refund references are manually recorded evidence.
2. **No scheduler or worker.** Overdue invoice transitions are lazy and bounded (up to 200 per invoice-list call and one on detail). There is no automatic renewal billing, dunning, reminder, or overdue audit event.
3. **No invoice document/tax features.** PDF generation, email delivery, tax/VAT, discounts, proration, credit notes, chargebacks, and revenue recognition are not implemented.
4. **Fixed plan code enum.** The five plan codes are database enum values. Adding a new plan code requires a schema migration; `POST /plans` only creates a catalog row for a code that is missing from the catalog.
5. **Provider event payload storage.** Only the canonical payload SHA-256 hash and evidence reference are stored. The original provider payload must be retained in the approved evidence store.
6. **Concurrent duplicate event import.** A unique index prevents duplicate events. A concurrent same-identity insert race can surface as generic `409 UNIQUE_CONFLICT`; a later retry returns the stored replay or `PROVIDER_EVENT_CONFLICT`.
7. **Four-eyes scope.** Separation is requester versus reviewer/executor; the approver may also execute. A stricter approver-versus-executor separation would require a product policy and additional constraint.
8. **Overlap enforcement.** Overlapping periods are rejected in the service under the subscription row lock; the DB has a unique exact-range constraint. A database exclusion constraint would require a `btree_gist` extension and is not assumed.
9. **No subscription-to-invoice status automation.** An overdue invoice does not automatically move the subscription to `PAST_DUE`, and a paid invoice does not automatically activate a subscription. These lifecycle policies need approval.
10. **AB-05 dashboard not updated.** `GET /dashboard/subscription-analytics` intentionally still returns `collectedRevenue: null`, `recognizedRevenue: null`, and `revenueDataStatus: "NO_BILLING_LEDGER"` to avoid an unapproved AB-05 contract change. AB-08 should integrate the new ledger and update tests/contract explicitly.
11. **No FX conversion.** Mixed-currency books must remain separate; no exchange-rate table or conversion policy exists.
12. **Hard-delete restrictions.** Billing and subscription-event foreign keys use `RESTRICT`, and append-only rows reference admins. Hard deletion of farms, subscriptions, or admins with financial history is intentionally blocked; retention and erasure workflows must use an approved soft-delete or anonymization policy.

## 14. AB-08 Readiness Assessment

AB-07 provides the authoritative ledger needed for AB-08 analytics, but AB-08 has not been started.

AB-08 can build on:

- `billing_plans` and `billing_plan_prices` for contracted plan value and currency-specific price history.
- `subscriptions` for active subscription counts and contracted MRR inputs.
- `billing_periods` and `invoices` for billed, outstanding, overdue, and invoiced amounts.
- `billing_payments` for verified collected payments and payment-method/provider mix.
- `refund_requests` for executed refunds and pending refund exposure.
- `payment_attempts` for attempt failure and conversion analysis, distinct from verified collections.
- `billing_provider_events` for reconciliation backlog and mismatch monitoring.

AB-08 must explicitly separate:

1. Contracted MRR / plan value (catalog price x active subscription, per currency).
2. Billed amount (invoices).
3. Collected gross (verified `billing_payments`).
4. Executed refunds (`refund_requests` with `status = EXECUTED`).
5. Net collected (collected gross minus executed refunds).
6. Outstanding and overdue invoice balances.
7. Recognized revenue, which requires an approved accounting policy and is not currently modeled.

AB-08 must not hardcode BDT, must aggregate in SQL with bounded date ranges, and should review whether global `billing_payments.paidAt` and `refund_requests.executedAt` indexes are needed for cross-farm analytics. AB-08 should also update the AB-05 dashboard contract and tests deliberately rather than silently changing existing response semantics.

## 15. Conclusion

AB-07 is implemented as a production-oriented modular monolith billing domain with explicit currency, exact monetary precision, transactional mutations, idempotency, row locking, four-eyes refund approval, append-only ledgers, audit logging, and database-level integrity checks. Existing mobile contracts and farm-sale payment data are preserved. No real payment provider is connected and no AB-08 work has started.
