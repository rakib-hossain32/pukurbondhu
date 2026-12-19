# PukurBondhu - Backend Refactoring Roadmap

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Ordered remediation plan for the existing modular monolith and Admin API
**Mode:** Planning only. No source, schema, migration, or mobile behavior was changed. Wait for the next implementation instruction before editing code.

## 1. Release Position

**Current verdict:** NOT PRODUCTION-READY.

Phase 12D acceptance remains denied: **237 checks, 219 pass, 18 fail (2 Critical, 7 High, 9 Medium)**. This audit adds repository-secret and reliability findings, including a tracked `backend/.env` (P0) and false `VERIFIED` backup records (P0).

The target remains the **existing modular monolith**. Do not create a second Admin backend, duplicate Admin APIs, rewrite mobile endpoints, or change mobile behavior. New capabilities extend existing feature modules behind `/api/v1/admin`.

## 2. Priority Summary

| Priority | Theme | Representative findings | Gate |
|---|---|---|---|
| P0 | Secret and critical tenant isolation | `AB-ARCH-01` tracked `.env`; `AB-RBAC-01`/`API-04`/`API-05` self-grant; `AB-PERF-01` false backup verification | Stop-the-line before any non-test exposure |
| P1 | Auth, RBAC, data lifecycle, core domain | `AB-AUTH-02..07`; `AB-RBAC-02..05`; `AB-DB-03/04`; missing billing/content/notification/backup capabilities | Phase 12D Critical/High closure + production capability gates |
| P2 | Contract, architecture, audit, performance | OpenAPI, pagination, parser errors, idempotency, audit atomicity, aggregation, timeouts, rate limiting | Production hardening and scale readiness |
| P3 | Optional enhancements | Conditional requests, read-only degradation, advanced analytics UX | Post-launch |

## 3. Ordered Workstreams and Dependencies

```text
Phase 0 Stop-the-line (P0)
  -> Phase 1 Auth/RBAC/Data Integrity closure (P1)
      -> Phase 2 API/RBAC Contract Foundation (P1/P2)
          -> Phase 3 Admin Domain Completion (P1)
              -> Phase 4 Database and Audit Hardening (P1/P2)
                  -> Phase 5 Performance, Reliability, Observability (P2)
                      -> Phase 6 External Integrations and Production Readiness
```

No phase should be skipped. In particular:

- Do not implement billing or revenue analytics before Phase 0 secret rotation and Phase 1 permission boundaries.
- Do not run production schema migrations before a real backup/restore procedure exists.
- Do not publish OpenAPI as stable before parser errors, auth semantics, and pagination conventions are fixed.
- Do not integrate FCM/backup providers before job/idempotency/retry foundations exist.

## 4. Phase 0 - Stop-the-Line Security and Data Integrity

**Objective:** Remove immediate compromise and false-assurance risks.

| Task | Finding | Action | Acceptance |
|---|---|---|---|
| 0.1 Remove tracked secret | `AB-ARCH-01`, `AB-AUTH-01` | Untrack `backend/.env`; add `.env`/`.env.*` ignore rules except `.env.example`; rotate database credential and any other exposed secret; audit Git history and CI caches | `git ls-files backend/.env` returns empty; secret scanner passes; old credential revoked; no secret values in docs |
| 0.2 Contain support self-grant | `AB-RBAC-01`, `AB-DB-01`, `API-04`/`API-05` | Immediately remove `admin.support.manage` from `SUPPORT_AGENT` or disable grant creation for support agents; block `targetAdminId === actor.id`; require independent approval | Phase 12D API-04/API-05 fail closed; audit records denial; no regression to legitimate SUPER/OPERATIONS support inspection |
| 0.3 Disable false backup verification | `AB-PERF-01` | Stop recording `VERIFIED` without an executed, checksummed backup; mark provider `NOT_IMPLEMENTED` or `NOT_CONFIGURED` honestly | No new false `VERIFIED` records; existing false records identified; backup status cannot mislead operators |
| 0.4 Revoke exposed sessions/credentials | `AB-AUTH-01`, `AB-AUTH-07` | After secret rotation, invalidate admin sessions and rotate JWT/MFA secrets if they were in tracked env; force re-authentication | Old tokens rejected; security event recorded |

Dependencies: none. This phase starts before any feature work.

## 5. Phase 1 - Phase 12D Critical and High Closure

**Objective:** Close every Critical/High acceptance failure and make Admin authorization/MFA trustworthy.

### 5.1 Authentication and Session Closure

| Task | Finding | Required behavior |
|---|---|---|
| 1.1 Enforce MFA token type | `AB-AUTH-02`, `AUTH-11` | `enroll`/`verify` accept only `admin_mfa_challenge`; reject `admin_access` |
| 1.2 Bind challenge to session | `AB-AUTH-04`, `AUTH-12` | Store exact challenge token hash/JTI, verify on use, single-use/rotate, reject replay |
| 1.3 Validate session on MFA enrollment | `AB-AUTH-03`, `AUTH-13` | Load session; require active admin, unrevoked, unexpired, admin binding; reject logged-out sessions |
| 1.4 Require MFA for all platform roles | `AB-AUTH-07` | Set MFA requirement for `SUPPORT_AGENT`/`CONTENT_MANAGER` (or successor roles) and enforce server-side |
| 1.5 Password recovery/change | `AB-AUTH-05` | Secure single-use reset tokens, expiry, generic responses, audit, session revocation |
| 1.6 Step-up verification | `AB-AUTH-06` | Fresh MFA assertion for grants, staff/RBAC, config, backup, future refunds/audit export |

### 5.2 Authorization and Data Closure

| Task | Finding | Required behavior |
|---|---|---|
| 1.7 Split dashboard permissions | `AB-RBAC-02`, `RBAC-POLICY-01/02/03/04` | Finance, health, and audit activity require their own permissions; remove before/after from dashboard |
| 1.8 Mask subscription fields | `AB-RBAC-04`, `PRIV-03` | Farm registry returns subscription fields only with subscription permission |
| 1.9 Fix deletion transitions | `AB-DB-04`, `PRIV-08` | `DELETED -> ACTIVE` forbidden; explicit exception workflow only if legally approved |
| 1.10 Fix deletion graph/idempotency | `AB-DB-03`, `PRIV-07`/`PRIV-09` | Terminal decision idempotent; define/execute farm/member/subscription retention/ownership policy; duplicate audit prevented |
| 1.11 Parser error mapping | `AB-API-02`, `API-17`/`API-18` | Malformed JSON -> 400 `INVALID_JSON`; >1 MB -> 413 `PAYLOAD_TOO_LARGE` |
| 1.12 Campaign dispatch guard | `AB-PERF-02`, `API-21` | Target filters honored or rejected; repeat dispatch idempotent or 409; push status honest |

**Exit gate:** Re-run Phase 12D automated suites and new regression tests. Acceptance requires **0 Critical, 0 High**, and explicit evidence for each closed ID. Do not claim completion from static inspection alone.

## 6. Phase 2 - API and RBAC Contract Foundation

**Objective:** Establish a stable, testable Admin API and permission model before adding more domains.

### 6.1 RBAC Foundation

1. Adopt the target permission catalog in `PLATFORM_RBAC_DESIGN.md` with legacy compatibility aliases.
2. Split support grant request/approve/revoke/use; enforce four-eyes and ticket-farm binding.
3. Enforce field-level scopes for user/farm/audit/health/finance data.
4. Add a privilege-ceiling check for staff/role assignment and prohibit self-escalation.
5. Add migration/seed tests for role-permission mappings and route coverage.

### 6.2 API Contract Foundation

1. Add an OpenAPI 3.1 specification for the exact 48 current Admin routes with permission extensions and shared schemas.
2. Standardize success/error envelopes and publish the error-code catalogue.
3. Standardize pagination (`page/pageSize` with max + cursor option), filtering, and sort allowlists; eliminate fixed `take: 50` where clients need history.
4. Validate `x-request-id` charset/length; preserve server-generated fallback.
5. Add Admin `Idempotency-Key` support with TTL and conflict detection.
6. Add contract tests validating route schemas/DTOs against OpenAPI and CI linting.
7. Document action endpoint and collection-upsert conventions; avoid breaking `/api/v1` consumers without a versioning/deprecation plan.

**Dependencies:** Phase 1 auth/RBAC closure.

**Exit gate:** OpenAPI lint and contract tests pass; every protected route has an explicit permission and negative test; no Admin mutation relies on client-side idempotency.

## 7. Phase 3 - Admin Domain Completion

**Objective:** Deliver the missing production Admin capabilities without duplicating existing modules or changing mobile behavior.

### 7.1 Users and Account Lifecycle

- Add user detail, verification state/evidence, session list/revoke, activity history, and richer search/filtering with privacy controls.
- Enforce allowed status transitions and define deletion/retention semantics for owned farms, memberships, and subscriptions.
- Add idempotent deletion decision workflow and user-scoped audit query support.

### 7.2 Farms and Support Access

- Add farm detail, owner/member summary with masking, verification workflow, status management, and farm activity history.
- Implement support grant request -> independent approval -> time-limited use -> revoke/expire lifecycle.
- Validate ticket exists, belongs to the farm, and is open; validate target admin active and permitted.
- Add negative tests for self-grant, self-approval, expired/revoked grant, wrong farm, missing reason, and support role escalation.

### 7.3 Subscriptions and Billing

- Define plan catalog/pricing versions and entitlements.
- Add subscription detail and event history.
- Add authoritative payment, invoice, refund, reconciliation, and billing analytics models; keep farm-sale `Payment` separate.
- Require Decimal SQL aggregation and separate contracted MRR, billed, collected, outstanding, refunded, and recognized revenue definitions.
- Implement refund request/approve/execute with four-eyes approval and audit.

### 7.4 Content, Notifications, and Support

- Add feed category and water-quality reference management.
- Add educational content, expert review, draft/review/published/archived workflow, and version history.
- Add notification templates, audience preview/selection, scheduling, per-recipient delivery tracking, retry, and history.
- Fix support ticket numbering with a unique sequence, validate assignee active/support role, add SLA breach reporting, and expose support-scoped audit history.

### 7.5 Monitoring, Staff, and Backup

- Add background-job status, system error groups, live integration probes, storage/queue metrics, and safe operational alerts.
- Add Admin detail, permission/role management, password reset, MFA reset, and security event feed.
- Implement real backup execution, checksum/verification, restore workflow with approval, scheduling, retention, and failure alerts.

**Dependencies:** Phase 2 permission codes and OpenAPI; approved product/data requirements for each domain.

**Exit gate:** Each new endpoint has permission tests, DTO/OpenAPI contract, audit events, negative tests, and no mobile contract regression.

## 8. Phase 4 - Database and Audit Hardening

**Objective:** Make schema evolution, tenancy, and audit accountability production-grade.

1. Design and review forward-only migrations for billing, subscription events, support grant lifecycle, content versions/review, notification delivery/retry, background jobs/errors, and audit fields/hash chain.
2. Add allowed state-transition enforcement and database constraints where stable; add idempotency/uniqueness constraints for terminal workflows.
3. Add structured tenant/farm/actor snapshot fields to audit records; make high-risk audit writes transactional via outbox or same-transaction insertion.
4. Replace key-name-only redaction with allowlisted DTO diffs and value-pattern scrubbing; remove PII from `targetId`.
5. Add audit hash chain/checkpoint and external immutable sink; restrict DB roles so app role can append/read but not mutate/truncate audit tables.
6. Add retention classes, cleanup/partition jobs, archive/export, and bounded query filters (`targetId`, date, actor, requestId, farmId).
7. Evaluate PostgreSQL RLS for tenant-owned tables with a tested session-context design; do not rely on RLS instead of service checks.
8. Rehearse migrations on PGlite and staging from a real backup; verify rollback/roll-forward plan. Never run destructive migration without approval.

**Dependencies:** Phase 3 approved domain models; Phase 0/1 real backup and security controls; Phase 2 audit permission split.

**Exit gate:** Migration rehearsal passes; audit chain verification passes; tamper/forgery tests fail closed; deletion/retention tests pass; no schema change without review.

## 9. Phase 5 - Performance, Reliability, and Observability

**Objective:** Meet production SLOs and eliminate single-instance operational assumptions.

1. Replace JS full-row aggregation with SQL aggregates, percentile queries, bounded windows, read models/caching where freshness permits, and Decimal-safe money aggregation.
2. Add request/query timeouts, max analytics spans, Prisma `statement_timeout`, and configured `pg` pool limits/observability.
3. Replace in-memory rate limiting with a shared store; configure exact `trust proxy` hops; add sensitive-route limits.
4. Add forced graceful-shutdown deadline, signal dedupe, `unhandledRejection`/`uncaughtException` handling, and readiness/liveness separation.
5. Add background job runner with retries/backoff/dead-letter for notifications, backups, retention, verification, and SLA checks.
6. Add sampling/retention/partitioning for `ApiRequestMetricLog`; avoid health/monitoring self-amplification; add TTL cleanup for `IdempotencyRecord`.
7. Integrate APM/Sentry/OpenTelemetry-compatible tracing and log aggregation with redaction; add alerting for 5xx, latency, queue depth, failed jobs, stale backups, and lockouts.
8. Add EXPLAIN review, load/soak tests, SLOs, and failure-injection tests.

**Dependencies:** Phase 2 contract/OpenAPI; Phase 4 indexes/partitions/audit.

**Exit gate:** Documented SLOs met under load; no unbounded table/query; readiness reflects dependencies; dashboards/alerts operate without exposing secrets.

## 10. Phase 6 - External Integrations and Production Readiness

**Objective:** Complete real provider integrations and verify the platform under production-like conditions.

1. Integrate real FCM push delivery with per-recipient receipts, retries, dead-letter, and honest campaign status.
2. Integrate object storage/cloud backup and verify restore with checksum, encryption, retention, and scheduled drills.
3. Integrate SMS OTP provider and Sentry/Play Vitals health probes with timeout/circuit breaker/retry policies.
4. Move secrets to managed secret storage; implement key rotation (`kid`/session version) and documented emergency revocation.
5. Run security testing (authorization matrix, tenant isolation, auth/MFA, injection/parser, rate-limit, dependency/secret scans).
6. Run disaster-recovery restore test and incident-response tabletop; verify audit export/chain and retention.
7. Publish runbooks, SLOs, on-call alerts, and API deprecation/support policy.

**Dependencies:** Phases 1-5.

**Exit gate:** Production readiness review signed off with evidence; Phase 12D and new security/load/DR suites pass; no P0/P1 open.

## 11. Cross-Cutting Acceptance Criteria

Before production:

- Zero Critical/High findings in Phase 12D and this audit's P0/P1 list.
- `backend/.env` untracked, credential rotated, secret scanning active.
- Every Admin route has explicit server-side permission, negative tests, DTO/OpenAPI contract, and audit coverage where required.
- Support farm access requires independent approval, ticket-farm consistency, reason, expiry, and revoke; self-grant impossible.
- MFA challenge tokens are type-checked, session-bound, single-use; all platform roles require MFA; step-up protects high-risk actions.
- No `DELETED` reactivation; deletion graph/retention policy implemented and tested.
- Parser errors return 400/413; Admin mutations are idempotent where required.
- Revenue metrics come from an authoritative billing ledger and distinguish contracted/billed/collected/outstanding/refunded/recognized values.
- Backup execution, verification, and restore are real and tested; no false `VERIFIED` status.
- Audit writes are atomic with high-risk mutations; tamper evidence and retention exist.
- No unbounded query/table; timeouts, shared rate limits, readiness, graceful shutdown, and observability are configured.
- Existing mobile contracts and mobile behavior remain unchanged unless separately approved.

## 12. Suggested Verification Sequence

1. Unit tests for guards, validators, DTOs, state machines, and redaction.
2. PGlite integration tests for permissions, audit atomicity, deletion, grants, billing, and migrations.
3. Phase 12D manual audit scripts (`backend/tests/manual/phase12d-*.ts`) re-run with safe fixtures.
4. OpenAPI lint and contract tests.
5. Load/soak tests against staging with representative data volume.
6. Security and disaster-recovery drills.

## 13. Stop Condition for AB-01

AB-01 ends with this audit. No code, schema, migration, mobile behavior, or duplicate Admin API has been changed. Await the next implementation instruction before starting Phase 0.



