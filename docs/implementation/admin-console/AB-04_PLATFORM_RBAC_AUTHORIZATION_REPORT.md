# PukurBondhu Admin Console - AB-04 Platform RBAC and Authorization Architecture

**Phase:** AB-04
**Date:** 2026-12-19
**Role:** Staff Security Engineer - multi-tenant SaaS authorization
**Scope:** Platform Admin authorization, object-level access, support-access grant lifecycle, least-privilege response filtering, and separation of Platform RBAC from Mobile Farm RBAC
**Status:** Implemented and verified; stops at AB-04

**Primary inputs:** `docs/admin-backend-audit/PLATFORM_RBAC_DESIGN.md`, `docs/admin-backend-audit/ADMIN_AUTHENTICATION_SECURITY_AUDIT.md`, and `docs/admin-backend-audit/DATABASE_AND_TENANT_ISOLATION_AUDIT.md`.

> **Post-AB-06 catalog update (2026-12-19):** AB-06 added 10 user/farm lifecycle permissions to the shared RBAC catalog, expanding it from 40 to 50 permissions. Current role totals are `SUPER_ADMIN` 50, `OPERATIONS_ADMIN` 33, `FINANCE_ADMIN` 15, `SUPPORT_AGENT` 11, and `CONTENT_MANAGER` 4. The 40-permission counts and AB-04 matrix below remain the historical AB-04 verification baseline; the current matrix is in `ADMIN_RBAC_VERIFICATION.md` and the AB-06 changes are in `AB-06_USER_AND_FARM_MANAGEMENT_REPORT.md`.

## 1. Executive Outcome

AB-04 replaces the coarse legacy `admin.*` permissions with a granular `platform.*` permission catalog, enforce-by-default backend checks, object-level and actor-separation controls, field-level response filtering, and a revocable, independently approved support-access grant lifecycle.

Key outcomes:

- **40 unique `platform.*` permissions** are seeded into PostgreSQL and mapped to the five administrative roles. The six billing lifecycle permissions (`platform.plans.manage`, `platform.billing.invoice.manage`, `platform.billing.payment.record`, `platform.billing.reconcile`, `platform.billing.refund.request`, `platform.billing.refund.approve`) are present in the shared worktree from concurrent billing-domain work; no billing route was added or changed by AB-04.
- **Deny-by-default authorization:** every protected Admin API route requires `requireAdminAuth` plus an explicit `requireAdminPermission(...)` check. Permissions are loaded from `AdminRolePermission` in PostgreSQL on every request and are never read from JWT claims, headers, or request bodies.
- **Platform RBAC is isolated from Mobile Farm RBAC:** platform permissions use `platform.*`; mobile farm roles remain `OWNER`, `MANAGER`, `WORKER`, and `ACCOUNTANT` and cannot be used as admin authority.
- **No support self-grant:** `SUPPORT_AGENT` no longer holds any `platform.support.grant.*` permission. Farm inspection requires an approved grant requested and approved by independent administrators plus recent MFA step-up and an `x-support-reason` header.
- **SUPER_ADMIN is not an authorization bypass:** every farm inspection, including `SUPER_ADMIN`, requires an approved, ticket-bound, unexpired grant, fresh step-up, and a descriptive reason. Staff role changes still enforce the actor privilege ceiling and SUPER_ADMIN protection.
- **Object-level and field-level least privilege:** dashboard metrics, farm subscription metadata, subscription prices/events/billing summaries, audit before/after detail, and internal support notes are filtered server-side by permission.
- **Support grant lifecycle:** `PENDING -> APPROVED -> REVOKED`, with expiry derived at read/use time and database CHECK constraints enforcing requester/approver/target separation when a grant is approved.
- **Regression remediation:** campaign dispatch is now atomic and single-use, audience targeting is implemented without a 500-recipient cap, deletion anonymizes linked farm memberships, and subscription updates perform their plan-catalog lookup inside the same transaction (fixing a PGlite/production pool correctness defect detected during verification).

**AB-04 verdict:** **PASS - authorization controls are ready for AB-05 consumption.**

**Whole Admin Console production status:** **NOT PRODUCTION-READY.** AB-04 closes the authorization blockers, but whole-console release still requires functional UI/BFF integration for operation modules, removal of remaining placeholder/static pages, external provider configuration, and the AB-03 deployment prerequisites documented separately.

## 2. Scope, Boundaries, and Design Rules

In scope:

1. Audit existing Admin roles and permissions.
2. Define the granular permission catalog and role mappings.
3. Enforce authorization in backend middleware and services.
4. Enforce object-level authorization for users, farms, subscriptions, support tickets, grants, and staff.
5. Prevent cross-role dashboard/financial/audit/health leakage.
6. Enforce ticket-to-farm consistency and requester/approver/target separation for support grants.
7. Require MFA and recent step-up for privileged operations.
8. Apply field-level response filtering and permission-aware BFF/UI rendering.
9. Verify the implementation with positive and negative authorization tests.

Out of scope:

- Mobile Farm RBAC (`FarmRole`) was not changed and remains a separate authorization domain.
- AB-05 analytics implementation, AB-07 billing implementation, and later phases were not started by AB-04.
- Placeholder Admin UI pages were not converted into production CRUD screens.
- No production/destructive data operations were performed.

Design rules enforced:

- Frontend visibility is not authorization; every privileged action is re-checked on the server.
- Client-supplied roles, permissions, and identity claims are ignored as authority.
- A permission is granted only by seeded `AdminRolePermission` rows; all other requests deny by default.
- Support inspection is time-limited, reason-bound, ticket-bound, independently approved, audited, and revocable.
- `SUPER_ADMIN` is subject to object-level, separation, step-up, and deleted-user immutability rules.
- Response DTOs omit fields the caller is not permitted to receive rather than relying on UI hiding.

## 3. Threat Analysis and Trust Boundaries

### 3.1 Trust boundaries

1. **Browser / Admin UI -> Next.js BFF:** untrusted client input and cookies. The BFF forwards the backend bearer token server-side and never treats client-provided permissions as authority.
2. **Admin BFF / API client -> Express Admin API:** untrusted HTTP requests. `requireAdminAuth` validates the JWT, token type, signature, issuer, audience, session hash, session expiry/revocation, account status, and MFA state. `requireAdminPermission` then checks PostgreSQL-backed permissions.
3. **Express services -> PostgreSQL:** trusted application code with least-privilege query projections. Object relationships, actor separation, and conditional status transitions are checked in services and reinforced by database constraints where practical.
4. **Admin actors vs. farmer data:** every cross-tenant/user/farm read or mutation is gated by a domain permission and an object-specific rule; sensitive farm inspection additionally requires a support grant.
5. **Platform Admin RBAC vs. Mobile Farm RBAC:** separate role/permission tables and token audiences; neither domain can authenticate or authorize into the other.

### 3.2 Threat analysis

| Threat | Attack path | Pre-AB-04 exposure | AB-04 control | Verification |
|---|---|---|---|---|
| Self-granted farm inspection | `SUPPORT_AGENT` creates a grant for itself, then inspects a farm | Critical: `admin.support.manage` guarded grant creation; grant had no independent approval | `SUPPORT_AGENT` has no grant request/approve/revoke permission; grant targets cannot equal requester; approver cannot be requester or target; DB CHECK enforces separation | AB-04 suite support lifecycle test; RBAC audit 172/172 |
| Support grant replay after expiry/revocation | Reuse an old grant ID or closed ticket | No revoke endpoint; ticket/farm mismatch not fully checked | Active-grant query requires `APPROVED`, `revokedAt IS NULL`, future `expiresAt`, non-null ticket; guard re-checks ticket farm and active ticket status; revoke endpoint writes terminal state | Expired/revoked/closed-ticket/wrong-farm cases tested |
| Cross-role dashboard leakage | Restricted role calls finance, monitoring, or audit endpoints | Dashboard endpoints all used one broad permission | Separate permissions on all dashboard routes; overview metrics gated per domain; BFF skips unauthorized requests; UI renders only returned capabilities | AB-04 suite; `RBAC-POLICY-01..06`; RBAC audit |
| Field leakage inside allowed endpoints | Role lacks billing/audit/detail/ticket-note permission but receives sensitive fields | Farm list exposed subscription metadata; audit exposed before/after JSON; internal notes returned | `platform.subscriptions.read` gates farm `subscription`; `platform.billing.read` gates price/amount/currency/billing summary; `platform.audit.details.read` gates `beforeJson`/`afterJson`; `platform.support.tickets.notes` gates internal notes | AB-04 least-privilege field test |
| Client-supplied authority | Forged `x-admin-role`, body `permissions`, or `roleCode` | Not trusted, but must remain regression-tested | Permission set derived only from session role permissions loaded from DB; Zod strips unknown fields; service ignores claims | Forged header/body test returns 403 |
| Privilege escalation through staff management | Non-super admin creates/edits SUPER_ADMIN or grants a role exceeding own permissions | Only partial SUPER_ADMIN checks | `assertRoleWithinActorCeiling` compares target role permissions to actor permissions; only SUPER_ADMIN can create or modify SUPER_ADMIN; self-suspension blocked; role/status changes revoke target sessions transactionally | AB-04 staff escalation test |
| Cross-farm/IDOR access | Caller swaps `farmId`, `ticketId`, `grantId`, `userId`, or `subscription` ID | Partial checks | Resource lookups are scoped (`grantId + farmId`), ticket farm is compared to `farmId`, grant is scoped to target admin + farm, subscription operations resolve by farm ID with authorization | Cross-farm grant/revoke and wrong-ticket tests |
| Deleted-user reactivation | Reactivate a `DELETED` user through status endpoint | Previously possible (`PRIV-08`) | Status mutation rejects `DELETED` with 409; deletion decisions are terminal; memberships are anonymized/archived; tickets for deleted users are rejected | AB-04 deleted-user test |
| Repeated/double writes | Re-dispatch campaign, repeat terminal deletion decision, repeat grant revocation | Campaign dispatch was replayable; terminal decisions could repeat | Atomic campaign claim returns 409 on replay; terminal deletion/grant transitions return 409; subscription update uses idempotency key support with in-transaction lookup | AB-04 campaign test; operations audit |
| Revoked/stale session retains old role | Role change or suspension while session is live | Role changes could leave old access active | Role change and suspension revoke all active sessions in the same transaction; authorization refreshes permissions from DB per request | AB-04 staff role-change test |
| Mobile/admin token confusion | Use mobile token on admin API or admin token on mobile API | Separate JWT audiences, still tested | Domain-specific issuer/audience and token type; admin auth loads an active admin session and MFA state | AB-04 token separation test; auth audit 15/15 |
| Sensitive-data leakage in logs/audit | Passwords/tokens/OTP/recovery codes written to logs/audit | Redaction existed but needed authorization gating | Audit writer key-based redacts sensitive payloads; audit detail fields are gated by `platform.audit.details.read`; gateway/dashboard never exposes secret hashes | Operations/privacy audit 26/26 |

## 4. Platform Permission Catalog

The catalog is defined in `backend/src/database/seed-rbac.ts` (`ADMIN_PERMISSIONS`). `seedRbacAndCatalog` upserts current permissions, deletes stale legacy `admin.*` rows, and re-seeds the five role mappings. All permissions use the `platform.` namespace.

| # | Permission | Module | Description |
|---:|---|---|---|
| 1 | `platform.dashboard.read` | dashboard | Read the permission-filtered platform overview aggregate |
| 2 | `platform.users.read` | users | Search mobile users and read masked user summaries |
| 3 | `platform.users.suspend` | users | Suspend a mobile user account and revoke sessions |
| 4 | `platform.users.restore` | users | Reactivate a suspended mobile user account |
| 5 | `platform.users.deletion.review` | users | Review and decide account deletion requests |
| 6 | `platform.farms.read` | farms | Read the farm registry and non-financial operational metadata |
| 7 | `platform.support.inspect` | support | Inspect a farm through an approved, ticket-bound support grant |
| 8 | `platform.subscriptions.read` | subscriptions | Read subscription plan and status metadata |
| 9 | `platform.subscriptions.manage` | subscriptions | Change subscription plan, status, term and entitlement dates |
| 10 | `platform.billing.read` | billing | View subscription price and billing amount fields |
| 11 | `platform.billing.analytics.read` | billing | Read financial MRR and subscription mix analytics |
| 12 | `platform.plans.manage` | billing | Manage the subscription plan catalog, entitlements and pricing history |
| 13 | `platform.billing.invoice.manage` | billing | Create and void subscription invoices and billing periods |
| 14 | `platform.billing.payment.record` | billing | Record payment attempts and verified subscription payments |
| 15 | `platform.billing.reconcile` | billing | Import and resolve provider payment reconciliation events |
| 16 | `platform.billing.refund.request` | billing | Request a subscription payment refund |
| 17 | `platform.billing.refund.approve` | billing | Independently approve and execute a refund request |
| 18 | `platform.content.read` | content | Read species, announcements and notification campaigns |
| 19 | `platform.content.manage` | content | Create and update species, announcements and campaigns |
| 20 | `platform.notifications.send` | content | Dispatch notification campaigns to mobile users |
| 21 | `platform.support.grant.read` | support | Read support access grant requests for a farm |
| 22 | `platform.support.grant.request` | support | Request a time-limited support access grant |
| 23 | `platform.support.grant.approve` | support | Independently approve a support access grant request |
| 24 | `platform.support.grant.revoke` | support | Revoke or deny a support access grant |
| 25 | `platform.support.tickets.read` | support | Read farmer support tickets and conversations |
| 26 | `platform.support.tickets.create` | support | Create farmer support tickets |
| 27 | `platform.support.tickets.assign` | support | Assign support tickets to eligible administrators |
| 28 | `platform.support.tickets.update` | support | Update support ticket priority, status and satisfaction |
| 29 | `platform.support.tickets.reply` | support | Reply to farmer support tickets |
| 30 | `platform.support.tickets.notes` | support | Read and add internal support ticket notes |
| 31 | `platform.monitoring.read` | monitoring | Read API, database, sync and integration health metrics |
| 32 | `platform.config.read` | configuration | Read feature flags and application configuration |
| 33 | `platform.config.manage` | configuration | Change feature flags and application configuration |
| 34 | `platform.staff.read` | staff | Read administrative staff accounts and role summaries |
| 35 | `platform.staff.manage` | staff | Create, suspend and reactivate administrative staff accounts |
| 36 | `platform.staff.roles.manage` | staff | Assign administrative roles within the actor privilege ceiling |
| 37 | `platform.audit.read` | audit-logs | Read immutable administrative audit metadata |
| 38 | `platform.audit.details.read` | audit-logs | Read redacted before/after audit detail payloads |
| 39 | `platform.backup.read` | backup | Read backup history and verification metadata |
| 40 | `platform.backup.manage` | backup | Trigger backup status verification operations |

## 5. Role-to-Permission Matrix

Legend: `Y` = allowed by the seeded role mapping; `-` = denied by default. All five roles require MFA.

| Permission | SUPER_ADMIN | OPERATIONS_ADMIN | FINANCE_ADMIN | SUPPORT_AGENT | CONTENT_MANAGER |
|---|:---:|:---:|:---:|:---:|:---:|
| `platform.dashboard.read` | Y | Y | Y | Y | Y |
| `platform.users.read` | Y | Y | - | Y | - |
| `platform.users.suspend` | Y | Y | - | - | - |
| `platform.users.restore` | Y | Y | - | - | - |
| `platform.users.deletion.review` | Y | Y | - | - | - |
| `platform.farms.read` | Y | Y | Y | Y | - |
| `platform.support.inspect` | Y | Y | - | Y | - |
| `platform.subscriptions.read` | Y | Y | Y | - | - |
| `platform.subscriptions.manage` | Y | - | Y | - | - |
| `platform.billing.read` | Y | - | Y | - | - |
| `platform.billing.analytics.read` | Y | - | Y | - | - |
| `platform.plans.manage` | Y | - | Y | - | - |
| `platform.billing.invoice.manage` | Y | - | Y | - | - |
| `platform.billing.payment.record` | Y | - | Y | - | - |
| `platform.billing.reconcile` | Y | - | Y | - | - |
| `platform.billing.refund.request` | Y | - | Y | - | - |
| `platform.billing.refund.approve` | Y | - | Y | - | - |
| `platform.content.read` | Y | - | - | - | Y |
| `platform.content.manage` | Y | - | - | - | Y |
| `platform.notifications.send` | Y | - | - | - | Y |
| `platform.support.grant.read` | Y | Y | - | - | - |
| `platform.support.grant.request` | Y | Y | - | - | - |
| `platform.support.grant.approve` | Y | Y | - | - | - |
| `platform.support.grant.revoke` | Y | Y | - | - | - |
| `platform.support.tickets.read` | Y | Y | - | Y | - |
| `platform.support.tickets.create` | Y | Y | - | Y | - |
| `platform.support.tickets.assign` | Y | Y | - | Y | - |
| `platform.support.tickets.update` | Y | Y | - | Y | - |
| `platform.support.tickets.reply` | Y | Y | - | Y | - |
| `platform.support.tickets.notes` | Y | Y | - | Y | - |
| `platform.monitoring.read` | Y | Y | - | - | - |
| `platform.config.read` | Y | Y | - | - | - |
| `platform.config.manage` | Y | Y | - | - | - |
| `platform.staff.read` | Y | - | - | - | - |
| `platform.staff.manage` | Y | - | - | - | - |
| `platform.staff.roles.manage` | Y | - | - | - | - |
| `platform.audit.read` | Y | Y | Y | - | - |
| `platform.audit.details.read` | Y | - | - | - | - |
| `platform.backup.read` | Y | Y | Y | - | - |
| `platform.backup.manage` | Y | - | - | - | - |

Role totals: `SUPER_ADMIN` 40, `OPERATIONS_ADMIN` 23, `FINANCE_ADMIN` 14, `SUPPORT_AGENT` 10, `CONTENT_MANAGER` 4.

## 6. Route-to-Permission Matrix

All routes are mounted under `/api/v1/admin`. Except for `/auth/login`, `/auth/mfa/enroll`, and `/auth/mfa/verify`, every route requires `requireAdminAuth`. Every listed permission is enforced by `requireAdminPermission` at the router layer.

| Area | Method and path | Required permission(s) | Additional server-side controls |
|---|---|---|---|
| Auth | `POST /auth/login` | Public | Rate limit, lockout, password verification, challenge session creation |
| Auth | `POST /auth/mfa/enroll` | `admin_mfa_challenge` bearer token | Session/token-hash/account/MFA-state validation; rate limit |
| Auth | `POST /auth/mfa/verify` | `admin_mfa_challenge` bearer token | Single-use conditional session rotation, recovery-code consumption; rate limit |
| Auth | `GET /auth/me` | Authenticated | Returns DB-loaded permissions and MFA/step-up timestamps |
| Auth | `GET /auth/sessions` | Authenticated | Own sessions only |
| Auth | `POST /auth/logout` | Authenticated | Revokes current session |
| Auth | `DELETE /auth/sessions` | Authenticated | Revokes all own sessions |
| Auth | `DELETE /auth/sessions/:sessionId` | Authenticated | Self or `platform.staff.manage`; object ownership enforced in service |
| Auth | `POST /auth/step-up` | Authenticated | TOTP verification, 10-minute freshness, session throttling |
| Auth | `POST /auth/password/change` | Authenticated + recent step-up | Current-password check, reuse rejection, revokes all sessions |
| Dashboard | `GET /dashboard/overview` | `platform.dashboard.read` | Metrics additionally gated by users/farms/subscriptions/monitoring read permissions |
| Dashboard | `GET /dashboard/user-analytics` | `platform.users.read` | Bounded SQL aggregate |
| Dashboard | `GET /dashboard/farm-analytics` | `platform.farms.read` | Bounded SQL aggregate |
| Dashboard | `GET /dashboard/subscription-analytics` | `platform.billing.analytics.read` | Financial analytics denied to SUPPORT_AGENT and CONTENT_MANAGER |
| Dashboard | `GET /dashboard/system-health` | `platform.monitoring.read` | Health is not exposed through overview without this permission |
| Dashboard | `GET /dashboard/recent-activities` | `platform.audit.read` | `beforeJson`/`afterJson` only with `platform.audit.details.read` |
| Users | `GET /users` | `platform.users.read` | Masked phone only; explicit DTO projection |
| Users | `GET /users/deletion-requests` | `platform.users.deletion.review` | Masked phone only |
| Users | `POST /users/deletion-requests/:requestId/decision` | `platform.users.deletion.review` | Recent step-up; terminal-state conflict; EXECUTED erases PII, anonymizes memberships, revokes sessions |
| Users | `PATCH /users/:userId/status` | `platform.users.suspend` or `platform.users.restore` by requested status | Recent step-up; deleted users immutable; DELETION_PENDING requires deletion workflow; suspension revokes sessions |
| Farms | `GET /farms` | `platform.farms.read` | `subscription` field only with `platform.subscriptions.read` |
| Farms | `GET /farms/:farmId/support-access-grants` | `platform.support.grant.read` | Farm existence check; latest 50 grants; expired status derived |
| Farms | `POST /farms/:farmId/support-access-grants` | `platform.support.grant.request` | Recent step-up; target != requester; target active and holds inspect permission; ticket exists, matches farm, and is active |
| Farms | `POST /farms/:farmId/support-access-grants/:grantId/approve` | `platform.support.grant.approve` | Recent step-up; approver != requester and != target; pending/unexpired; ticket still matches and active; conditional transition |
| Farms | `POST /farms/:farmId/support-access-grants/:grantId/revoke` | `platform.support.grant.revoke` | Recent step-up; scoped to farm + grant; terminal-state conflict; conditional transition |
| Farms | `GET /farms/:farmId/support-inspect` | `platform.support.inspect` | Recent step-up + `x-support-reason` (min 8 chars) + active approved ticket-bound grant; redacted response; audited |
| Subscriptions | `GET /subscriptions` | `platform.subscriptions.read` | Price/currency omitted without `platform.billing.read` |
| Subscriptions | `GET /subscriptions/:farmId` | `platform.subscriptions.read` | Billing summary and price fields only with `platform.billing.read` |
| Subscriptions | `GET /subscriptions/:farmId/events` | `platform.subscriptions.read` | Event amounts/currency only with `platform.billing.read` |
| Subscriptions | `PATCH /subscriptions/:farmId` | `platform.subscriptions.manage` | Recent step-up; status-transition rules; idempotency support; plan lookup inside transaction; audit + event history |
| Content | `GET /content/species`, `/announcements`, `/campaigns` | `platform.content.read` | Read-only projections |
| Content | `POST /content/species`, `/announcements`, `/campaigns` | `platform.content.manage` | Recent step-up; audited mutations |
| Content | `POST /content/campaigns/:campaignId/dispatch` | `platform.notifications.send` | Recent step-up; atomic DRAFT/SCHEDULED claim; 409 replay; audience filters; no 500-recipient cap |
| Support | `GET /support/tickets` | `platform.support.tickets.read` | Masked user phone; explicit DTO projection |
| Support | `POST /support/tickets` | `platform.support.tickets.create` | User/farm consistency; deleted user rejected; membership/ownership checks |
| Support | `GET /support/tickets/:ticketId` | `platform.support.tickets.read` | Internal notes included only with `platform.support.tickets.notes` |
| Support | `PATCH /support/tickets/:ticketId` | Dynamic: `tickets.assign` for `assignedAdminId`, `tickets.update` for priority/status/CSAT | Assignee active and must hold `tickets.read`; empty patch requires `tickets.update` |
| Support | `POST /support/tickets/:ticketId/messages` | `tickets.notes` when `isInternalNote=true`, otherwise `tickets.reply` | First non-internal reply sets `firstRepliedAt` and `IN_PROGRESS` |
| Monitoring | `GET /monitoring/overview` | `platform.monitoring.read` | Failed-sync error text redacted and truncated |
| Configuration | `GET /configuration/flags`, `/settings` | `platform.config.read` | Explicit projections |
| Configuration | `PUT /configuration/flags`, `/settings` | `platform.config.manage` | Recent step-up; audited upsert |
| Staff | `GET /staff`, `/staff/roles` | `platform.staff.read` | No password hashes, MFA secrets, or recovery codes |
| Staff | `POST /staff` | `platform.staff.manage` | Recent step-up; actor permission ceiling; SUPER_ADMIN creation restricted |
| Staff | `PATCH /staff/:adminId/role` | `platform.staff.roles.manage` | Recent step-up; actor ceiling; SUPER_ADMIN protection; revokes target sessions transactionally |
| Staff | `PATCH /staff/:adminId/status` | `platform.staff.manage` | Recent step-up; no self-suspension; SUPER_ADMIN protection; suspension revokes target sessions |
| Audit | `GET /audit-logs` | `platform.audit.read` | `beforeJson`/`afterJson` only with `platform.audit.details.read`; read-only API |
| Backup | `GET /backup/status`, `/history` | `platform.backup.read` | Latest 50 history; no secrets |
| Backup | `POST /backup/trigger` | `platform.backup.manage` | Recent step-up; audited; reports `NOT_CONFIGURED` honestly when provider absent |

### 6.1 Billing-route integration note

The permission catalog contains six billing-lifecycle permissions introduced by concurrent billing-domain work. Concurrent AB-07 work now registers `/api/v1/admin/billing/*` routes with `requireAdminPermission(...)`, recent step-up on mutation endpoints, and requester/approver separation for refund review and execution. AB-04 did not author or modify those routes; it provides and verifies the shared permission catalog and authorization foundation.

## 7. Object-Level Authorization and Field-Level Filtering

### 7.1 Object-level rules

| Object | Authorization rule |
|---|---|
| Mobile user | `platform.users.read` for masked summary; suspend/restore/deletion decisions require their specific mutations; `DELETED` users cannot be reactivated or modified; deletion requests are not found for deleted users when creating new tickets |
| Farm | `platform.farms.read` for registry; support inspection additionally requires an approved grant for the exact `(adminId, farmId)` pair and an active matching ticket |
| Subscription | `platform.subscriptions.read` for plan/status; `platform.subscriptions.manage` for mutation; `monthlyPriceBdt`/currency/billing summary only with `platform.billing.read`; subscription events are always scoped by the subscription's farm |
| Support ticket | Ticket access requires `tickets.read`; creation verifies the user/farm relationship; assignment requires `tickets.assign` and validates the assignee holds `tickets.read`; internal notes require `tickets.notes`; grant validation requires `ticket.farmId === farmId` and an active ticket status |
| Support grant | Target must be active and hold `platform.support.inspect`; requester, target, and approver are distinct for approval; unexpired and unrevoked for use; expiry is derived in list output |
| Staff account | Only `SUPER_ADMIN` may create or modify a `SUPER_ADMIN`; actor can only assign roles whose permission set is a subset of the actor's own permissions; no self-suspension; role/status changes revoke sessions |
| Audit log | Append-only; read requires `platform.audit.read`; detail payloads require `platform.audit.details.read`; no update/delete API exists and DB triggers reject mutation |

### 7.2 Field-level filtering

| Surface | Sensitive fields | Required permission | Behavior when missing |
|---|---|---|---|
| `GET /dashboard/overview` | User metrics | `platform.users.read` | Metric group omitted and its SQL query skipped |
| `GET /dashboard/overview` | Farm metrics | `platform.farms.read` | Metric group omitted and its SQL query skipped |
| `GET /dashboard/overview` | Subscription counts | `platform.subscriptions.read` | Metric group omitted and its SQL query skipped |
| `GET /dashboard/overview` | Monitoring metrics | `platform.monitoring.read` | Metric group omitted and its SQL query skipped |
| `GET /dashboard/subscription-analytics` | MRR, plan/status mix | `platform.billing.analytics.read` | Route returns 403; BFF skips request and UI hides section |
| `GET /dashboard/system-health` | DB/API/sync/backup health | `platform.monitoring.read` | Route returns 403; BFF skips request and UI hides section |
| `GET /dashboard/recent-activities` | Audit metadata | `platform.audit.read` | Route returns 403; BFF skips request |
| Dashboard and `GET /audit-logs` | `beforeJson`, `afterJson` | `platform.audit.details.read` | Fields omitted from each audit DTO |
| `GET /farms` | `subscription: { plan, status }` | `platform.subscriptions.read` | `subscription` omitted for SUPPORT_AGENT and other roles without permission |
| `GET /subscriptions`, `GET /subscriptions/:farmId`, `GET /subscriptions/:farmId/events` | `monthlyPriceBdt`, `currency`, event `fromAmount`/`toAmount`, `billingSummary` | `platform.billing.read` | Fields and billing summary omitted |
| `GET /support/tickets/:ticketId` | Internal-note messages | `platform.support.tickets.notes` | Internal notes filtered out of `messages[]` |
| `GET /farms/:farmId/support-inspect` | Owner PII, finance, sales, subscription, cost data | Approved support grant + reason | Response contains only farm identity, status, pond summaries, and failed/conflict sync summaries with `redactionPolicy: "FINANCE_AND_OWNER_PII_REDACTED"` |

### 7.3 Frontend/BFF defense in depth

The Admin BFF (`admin/src/lib/server/dashboard-service.ts`) reads `/auth/me`, derives capabilities from the server-returned permission list, and skips calls the actor cannot make. The dashboard view model includes explicit capability flags for overview, user analytics, farm analytics, subscription analytics, monitoring, audit, farms, and subscriptions. The overview component renders only capability-backed sections, and the recent-farms table hides the plan column unless both farm and subscription read capabilities are present. The sidebar filter and navigation metadata hide inaccessible routes, but this is UX only; backend enforcement remains authoritative.

## 8. Support-Access Grant Lifecycle

### 8.1 State model

| State | Meaning | Allowed transitions |
|---|---|---|
| `PENDING` | Requested by an authorized administrator; not yet usable | `APPROVED` (independent approver), `REVOKED` |
| `APPROVED` | Independently approved, ticket-bound, active until `expiresAt` | `REVOKED`; effective `EXPIRED` when `expiresAt <= now` |
| `REVOKED` | Terminal denial/revocation | None (repeat revoke returns 409) |
| `EXPIRED` | Derived read/use state when `expiresAt <= now`; stored status may remain `PENDING`/`APPROVED` | No use; list output maps to `EXPIRED` |

Expiry is intentionally derived rather than requiring a background job. `findActiveAccessGrant` checks `expiresAt > now`; list endpoints map expired pending/approved rows to `EXPIRED`; approval rejects an already-expired request.

### 8.2 Lifecycle operations

1. **Request (`POST /farms/:farmId/support-access-grants`)**
   - Requires `platform.support.grant.request` and recent step-up.
   - Input: `targetAdminId`, `ticketId` (required), `durationMinutes` 15-240 (default 60), `reason` 8-300 characters.
   - Rejects target = requester (`SUPPORT_GRANT_SELF_TARGET`).
   - Target must exist, be `ACTIVE`, and hold `platform.support.inspect`.
   - Ticket must exist, belong to the same farm, and be in `OPEN`, `WAITING`, `IN_PROGRESS`, or `SNOOZED`.
   - Creates `PENDING` grant with `requestedByAdminId = actor.id`, future `expiresAt`, and writes `SUPPORT_ACCESS_REQUESTED` audit.
2. **Approval (`POST /farms/:farmId/support-access-grants/:grantId/approve`)**
   - Requires `platform.support.grant.approve` and recent step-up.
   - Rejects requester = approver (`SUPPORT_GRANT_SELF_APPROVAL`) and target = approver (`SUPPORT_GRANT_TARGET_APPROVAL`).
   - Rechecks pending/unrevoked/unexpired state, target active + inspect permission, and ticket existence/farm/active status.
   - Uses conditional `updateMany` (`id`, `status=PENDING`, `revokedAt IS NULL`, `expiresAt > now`) and returns 409 if the grant changed concurrently.
   - Writes `SUPPORT_ACCESS_APPROVED` audit.
3. **Use (`GET /farms/:farmId/support-inspect`)**
   - Requires `platform.support.inspect`, recent step-up, `x-support-reason` (min 8 chars), and an active approved grant.
   - Guard revalidates grant status, expiry, revocation, non-null ticket, ticket farm, and active ticket status on every request.
   - Denials write `FARM_SUPPORT_INSPECT_DENIED`; successes write `FARM_SUPPORT_INSPECT` with grant/ticket/expiry metadata.
   - Response is redacted (`FINANCE_AND_OWNER_PII_REDACTED`).
4. **Revocation (`POST /farms/:farmId/support-access-grants/:grantId/revoke`)**
   - Requires `platform.support.grant.revoke` and recent step-up.
   - Scoped to `(farmId, grantId)`; rejects already terminal grants with 409.
   - Conditional transition to `REVOKED` sets `revokedAt`, `revokedByAdminId`, and `revocationReason`; writes `SUPPORT_ACCESS_REVOKED` audit.

### 8.3 Database enforcement

Migration `0004_ab04_platform_rbac` adds:

- `SupportAccessGrantStatus` enum (`PENDING`, `APPROVED`, `REVOKED`, `EXPIRED`).
- Renamed `requestedByAdminId` FK and new `approvedByAdminId`/`revokedByAdminId` FKs.
- Status, approval, and revocation timestamps/reasons.
- Indexes for `(adminId, farmId, status, expiresAt)` and `(farmId, status)`.
- `support_access_grants_approved_separation_check`: an approved grant must be ticket-bound, have an approver, be unrevoked, have `expiresAt > createdAt`, and keep target, requester, and approver distinct.
- `support_access_grants_revoked_timestamp_check`: a revoked grant must have `revokedAt`.
- Legacy grants are explicitly marked `REVOKED` with a migration reason so pre-AB-04 grants cannot authorize access after deployment.

## 9. Staff Privilege Escalation and Actor Separation

Staff authorization combines route permissions with service-layer object checks:

- `platform.staff.read` is required for staff/role catalog reads.
- `platform.staff.manage` is required to create staff and change account status.
- `platform.staff.roles.manage` is required to change a staff member's role.
- All three mutation routes require recent MFA step-up.
- Only a `SUPER_ADMIN` can create a `SUPER_ADMIN` or modify/change the role of an account that is or is becoming `SUPER_ADMIN`.
- `assertRoleWithinActorCeiling` rejects assigning a role if any of that role's permissions is not held by the actor (`ADMIN_ROLE_PRIVILEGE_CEILING`).
- An administrator cannot suspend their own account.
- Role changes and suspensions revoke the target's active sessions inside the same database transaction as the account update.
- `SUPER_ADMIN` still cannot bypass support-inspection grant requirements or actor-separation checks.

## 10. Migration, Deployment, and Rollback Plan

### 10.1 Database migration

Migration: `backend/prisma/migrations/0004_ab04_platform_rbac/migration.sql`.

It performs the following changes atomically in one migration transaction:

1. Creates `SupportAccessGrantStatus` enum.
2. Drops the legacy `grantedByAdminId` FK and renames the column to `requestedByAdminId`.
3. Adds status, approver, revoker, approval/revocation timestamp and reason columns, plus `updatedAt`.
4. Marks every pre-AB-04 grant `REVOKED` with a migration reason so old grants cannot be reused.
5. Recreates FKs for requester, approver, and revoker.
6. Adds lookup indexes on `(adminId, farmId, status, expiresAt)` and `(farmId, status)`.
7. Adds CHECK constraints for approved-grant separation/ticket binding and revoked timestamps.

No schema migration is required for the permission catalog itself: `seedRbacAndCatalog` upserts the 40 `platform.*` rows, removes stale permission rows, and rebuilds `AdminRolePermission` mappings.

### 10.2 Deployment sequence

1. **Backup:** take a verified PostgreSQL backup/snapshot before applying `0004`.
2. **Pre-check:** confirm no running deployment depends on `grantedByAdminId`, the old optional `ticketId`, or the legacy grant-creation route semantics.
3. **Staging apply:** run `npm run prisma:validate`, then `npm run prisma:migrate:deploy` from `backend/`.
4. **Seed:** run the repository seed command (`npm run db:seed` in the target environment) to upsert the 40 permissions, delete stale `admin.*` permissions, update all five roles to `requiresMfa = true`, and refresh role mappings.
5. **Verify data:** confirm permission count is 40, no `admin.*` permission remains, all five roles have `requiresMfa = true`, and legacy grants are `REVOKED`.
6. **Deploy backend:** release the AB-04 backend before exposing the updated Admin UI. New grant requests require `ticketId`.
7. **Deploy Admin frontend/BFF:** release capability-aware navigation/dashboard code.
8. **Post-deploy smoke tests:** login + MFA, role allow/deny checks, support-grant request/approve/inspect/revoke, dashboard field filtering, audit detail gating, and logout/session reuse.
9. **Production apply:** repeat steps 3-8 after staging sign-off. Existing approved grants are intentionally invalidated by the migration; support staff must request new ticket-bound grants.

### 10.3 Rollback

The migration renames a column and adds enum/constraint state, so an in-place down migration is not provided. Rollback strategy:

- **Preferred:** forward-fix on top of the AB-04 schema.
- **Emergency rollback:** restore the pre-deployment PostgreSQL backup, redeploy the previous backend/admin build, and run the previous seed. Any AB-04 grants created after deployment are lost by a snapshot restore; export them first if audit continuity requires retention.
- Do not drop the separation constraints while keeping the AB-04 backend running.

### 10.4 Operational follow-ups

- Support and Operations staff need a documented workflow for requesting and independently approving grants now that legacy grants are revoked.
- Billing routes that consume the six billing-lifecycle permissions must be integrated with the same guard/step-up/separation patterns before FINANCE_ADMIN uses them.
- Run repeated support-grant audit review to confirm reason quality and no stale `APPROVED` grants remain unrevoked past their intended window.

## 11. Changed Files

### 11.1 Backend authorization, domain, and API

- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/0004_ab04_platform_rbac/migration.sql`
- `backend/src/database/seed-rbac.ts`
- `backend/src/common/audit/admin-audit-writer.ts`
- `backend/src/common/errors/app-error.ts`
- `backend/src/database/repositories/admin-audit.repository.ts`
- `backend/src/modules/admin/auth/guards/admin-permission.guard.ts`
- `backend/src/modules/admin/auth/services/admin-auth.service.ts`
- `backend/src/modules/admin/dashboard/dashboard.routes.ts`
- `backend/src/modules/admin/dashboard/controllers/dashboard.controller.ts`
- `backend/src/modules/admin/dashboard/dto/dashboard.dto.ts`
- `backend/src/modules/admin/dashboard/mappers/dashboard.mapper.ts`
- `backend/src/modules/admin/dashboard/repositories/dashboard.repository.ts`
- `backend/src/modules/admin/dashboard/services/dashboard.service.ts`
- `backend/src/modules/admin/dashboard/validations/dashboard.validation.ts`
- `backend/src/modules/admin/users/users.routes.ts`
- `backend/src/modules/admin/users/repositories/users.repository.ts`
- `backend/src/modules/admin/users/services/users.service.ts`
- `backend/src/modules/admin/farms/farms.routes.ts`
- `backend/src/modules/admin/farms/controllers/farms.controller.ts`
- `backend/src/modules/admin/farms/dto/farms.dto.ts`
- `backend/src/modules/admin/farms/repositories/farms.repository.ts`
- `backend/src/modules/admin/farms/services/farms.service.ts`
- `backend/src/modules/admin/farms/validations/farms.validation.ts`
- `backend/src/modules/admin/subscriptions/subscriptions.routes.ts`
- `backend/src/modules/admin/subscriptions/controllers/subscriptions.controller.ts`
- `backend/src/modules/admin/subscriptions/dto/subscriptions.dto.ts`
- `backend/src/modules/admin/subscriptions/mappers/subscriptions.mapper.ts`
- `backend/src/modules/admin/subscriptions/repositories/subscriptions.repository.ts`
- `backend/src/modules/admin/subscriptions/services/subscriptions.service.ts`
- `backend/src/modules/admin/subscriptions/validations/subscriptions.validation.ts`
- `backend/src/modules/admin/audit-logs/*` (routes, controller, DTO, mapper, service)
- `backend/src/modules/admin/support/*` (routes, controller, guard, mapper, repository, service, validations, and new `support-policy.ts`)
- `backend/src/modules/admin/staff/*` (routes, repository, service)
- `backend/src/modules/admin/content/*` (routes, repository, service)
- `backend/src/modules/admin/configuration/configuration.routes.ts`
- `backend/src/modules/admin/backup/backup.routes.ts`
- `backend/src/modules/admin/monitoring/*` (DTO, routes, repository, service)
- `backend/src/modules/farms/repositories/farms.repository.ts`
- `backend/src/modules/farms/services/farms.service.ts`

Subscription update note: the concurrent billing work added a plan-catalog lookup inside the update flow. AB-04 corrected that lookup to use the active transaction client (`findPlanCatalogEntryTx`) so PGlite and pooled deployments do not deadlock or hold a second connection while the row lock is held.

### 11.2 Admin frontend/BFF authorization and field visibility

- `admin/src/types/admin.ts`
- `admin/src/lib/navigation.ts`
- `admin/src/lib/server/dashboard-service.ts`
- `admin/src/lib/server/dashboard-types.ts`
- `admin/src/components/layout/app-sidebar.tsx`
- `admin/src/features/overview/components/pukurbondhu-overview.tsx`
- `admin/src/features/overview/components/recent-farm-signups.tsx`

### 11.3 Tests and audit tooling

- `backend/tests/10-ab04-platform-rbac-authorization.test.ts` (new AB-04 matrix, lifecycle, filtering, escalation, and regression suite)
- `backend/tests/04-admin-rbac-audit-and-monitoring.test.ts`
- `backend/tests/07-dashboard-api-verification.test.ts`
- `backend/tests/manual/phase12d-api-security-audit.ts`
- `backend/tests/manual/phase12d-auth-audit.ts`
- `backend/tests/manual/phase12d-operations-privacy-audit.ts`
- `backend/tests/manual/phase12d-rbac-matrix-audit.ts`
- `backend/tests/manual/verify-role-restrictions.ts`

### 11.4 Documentation

- `docs/implementation/admin-console/AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md` (this report)
- `docs/implementation/admin-console/ADMIN_RBAC_VERIFICATION.md`
- `docs/implementation/admin-console/ADMIN_ROLE_TEST_RESULTS.md`
- `docs/implementation/admin-console/ADMIN_SECURITY_AUDIT.md`
- `docs/implementation/admin-console/ADMIN_PRIVACY_AUDIT.md`
- `docs/implementation/admin-console/ADMIN_API_CONTRACT.md`
- `docs/implementation/admin-console/ADMIN_FINAL_ACCEPTANCE_REPORT.md`
- `docs/implementation/admin-console/ADMIN_DATABASE_MIGRATIONS.md`
- `docs/implementation/admin-console/DASHBOARD_DATA_SOURCE_MATRIX.md`
- `docs/implementation/admin-console/DASHBOARD_API_VERIFICATION.md`
- `docs/admin-backend-audit/PLATFORM_RBAC_DESIGN.md`

### 11.5 Concurrent worktree files not owned or reverted by AB-04

The workspace contained concurrent AB-05/AB-07 work during AB-04 verification, including `0005_ab05_analytics_indexes`, `0006_ab07_billing_domain`, `backend/src/modules/admin/billing/**`, `money.ts`, `currency.ts`, `redact-text.ts`, `timezone.ts`, the request-metrics repository, `11-ab05-admin-analytics.test.ts`, the AB-05 report, and related schema fields. AB-04 did not revert or take ownership of those changes. The six billing-lifecycle permissions in the shared catalog are part of that concurrent integration surface.

## 12. Security Test Matrix and Actual Results

### 12.1 Automated AB-04 regression suite

Command (from `backend/`):

```powershell
npx vitest run tests/10-ab04-platform-rbac-authorization.test.ts
```

Result: **8/8 passed**.

| Test | Coverage | Negative/security cases verified |
|---|---|---|
| Seeded catalog and deny-by-default mappings | Catalog uniqueness, `platform.*` namespace, no `admin.*`, all role mappings match DB, all roles require MFA, FarmRole isolation | Stale/invalid mapping detection; mobile roles cannot be platform permissions |
| Role allow/deny matrix on sensitive reads | All five roles against dashboard, user, farm, subscription, content, support, monitoring, configuration, staff, audit, and backup read surfaces | Missing permission returns 403 and writes `PERMISSION_ESCALATION_ATTEMPT` |
| Least-privilege response filtering | Dashboard overview, farm subscription metadata, subscription price/history, audit detail fields | CONTENT_MANAGER/SUPPORT_AGENT receive no financial/health/audit data; restricted fields are absent, not null-filled |
| Campaign single-use and audience filters | Re-dispatch returns 409; role/district/plan targeting; no duplicate notifications | Repeated write cannot duplicate notifications; invalid audience values target nobody |
| Support-grant lifecycle | Request, self-target block, wrong-farm ticket, closed ticket, inactive target, pre-approval inspect, self-approval, target approval, SUPPORT_AGENT approval denial, expiry, revocation, repeat revoke, wrong-farm revoke, closed-ticket inspect | All separation, ticket-binding, expiry, revocation, and grant-use negative cases |
| Recent step-up enforcement | Privileged mutations and support inspection with stale step-up | Stale step-up returns 403 `STEP_UP_REQUIRED`; fresh step-up succeeds |
| Staff privilege escalation | PERMISSIONS ceiling, SUPER_ADMIN creation/role/status protection, self-suspension block, role-change session revocation | Non-super actor cannot create/assign SUPER_ADMIN or a role with permissions it lacks; changed role revokes existing session |
| Deleted users, forged claims, token separation | Deleted membership anonymization, deleted-user immutability, duplicate terminal deletion decision, deleted-user ticket rejection, forged role/permission headers and body, mobile/admin token cross-use, logout session reuse | Forged claims cannot escalate; deleted users remain immutable; logged-out session returns 401 |

### 12.2 Phase 12D manual/security audit suites

All commands ran from `backend/`; each PGlite suite was run sequentially to avoid local in-memory database contention.

| Command | Total | Passed | Failed | Result |
|---|---:|---:|---:|---|
| `node --import tsx tests/manual/phase12d-run-audit.ts auth --strict` | 15 | 15 | 0 | PASS |
| `node --import tsx tests/manual/phase12d-run-audit.ts api --strict` | 25 | 25 | 0 | PASS |
| `node --import tsx tests/manual/phase12d-run-audit.ts rbac --strict` | 172 | 172 | 0 | PASS |
| `node --import tsx tests/manual/phase12d-run-audit.ts operations --strict` | 26 | 26 | 0 | PASS |
| `node --import tsx tests/manual/phase12d-integration-audit.ts` | 9 | 9 | 0 | PASS |
| `node --import tsx tests/manual/phase12d-rate-limit-audit.ts` | 1 | 1 | 0 | PASS |

Notable verified outcomes:

- `API-01` unauthenticated admin API calls: 401.
- `API-04`/`API-05` support self-grant and unauthorized inspection: closed (SUPPORT_AGENT receives 403 for grant creation; inspection requires independent grant).
- `API-06`/`PRIV-04` expired/revoked grant: 403.
- `API-08` missing/short support reason: 403 `SUPPORT_REASON_REQUIRED`.
- `API-21`/`OPS-10` duplicate dispatch and campaign targeting: fixed; repeat dispatch returns 409 and audiences are filtered.
- `RBAC-POLICY-01`/`02` financial analytics exposure to CONTENT_MANAGER/SUPPORT_AGENT: 403.
- `RBAC-POLICY-03`/`04` health/audit activity exposure: 403.
- `RBAC-POLICY-05` universal Admin MFA: all five roles `requiresMfa = true`.
- `RBAC-POLICY-06` dashboard metric filtering by domain permission: verified.
- `PRIV-07` deleted-account membership anonymization and documented retention policy: verified.
- `PRIV-08` deleted-account reactivation: 409.
- `PRIV-09` repeat terminal deletion decision: 409.

### 12.3 Build, lint, typecheck, and full regression

| Check | Command | Result |
|---|---|---|
| Prisma schema | `backend: npm run prisma:validate` | PASS |
| Backend typecheck/lint/build | `backend: npm run typecheck && npm run lint && npm run build` | PASS |
| Backend full tests | `backend: npm test` | **77/77 passed (21 files)** (see below) |
| Admin TypeScript | `admin: npx tsc --noEmit` | PASS |
| Admin lint | `admin: npm run lint` | PASS |
| Admin production build | `admin: npm run build` | PASS (23/23 pages) |
| Live `verify-role-restrictions.ts` | Requires running backend/admin + live DB | Not run in this verification pass |

**Backend full-suite note:** `npm test` ran 21 files / 77 tests, all passing. This includes the AB-04 suite and the concurrent AB-05/AB-07 suites. `npm run typecheck`, `npm run lint`, and `npm run build` also pass. No AB-07 failures remain in this verification pass; AB-04 did not modify or take ownership of the concurrent AB-07 implementation files.

Live browser/E2E and live database checks were not run because those require running services and environment secrets; no production or destructive operations were performed.

## 13. Remaining Risks and Unresolved Blockers

### AB-04 authorization residuals

1. **Billing lifecycle routes are owned by concurrent AB-07 work:** six billing permissions exist in the shared seed, and the current `/api/v1/admin/billing/*` routes use `requireAdminPermission`, recent step-up, and refund requester/approver separation. AB-04 did not perform a full functional audit of those routes; changes must preserve these guards.
2. **Support-grant UI workflow:** backend lifecycle endpoints are complete, but the Admin UI pages remain placeholders/static in this phase; operators currently need API tooling until the support/operations UI is implemented.
3. **Derived expiry:** `EXPIRED` is derived at read/use time rather than persisted by a scheduler. A periodic cleanup/audit job is a future operational enhancement, not an access-control gap.
4. **Rate-limit granularity:** authentication endpoints have dedicated rate limits; general admin mutations rely on the shared API limiter. Add operation-specific throttles if grant-request or campaign-dispatch abuse is observed.
5. **AB-03 inherited residuals:** password recovery is not implemented because no approved email/reset infrastructure exists; rate-limit storage is single-instance unless configured for a shared store; MFA/JWT secrets have no key-version rotation; live bearer sessions have an 8-hour lifetime without idle timeout.

### Whole Admin Console release blockers (not AB-04 authorization failures)

- Multiple console pages remain `ModulePlaceholder` (farms, backup, users, content, audit-logs, configuration, admins, notifications, subscriptions, monitoring, settings); `/support` still uses a static/demo workflow.
- External providers (backup bucket, object storage, push, observability) are not configured, so those features honestly report `NOT_CONFIGURED`.
- AB-07 billing and AB-05 analytics are concurrent, independently owned phases; AB-04 verifies the shared authorization foundation, not their end-to-end product acceptance.
- Deployment prerequisites from AB-03 (shared rate-limit store, secret-rotation procedure, password-recovery decision, staging smoke tests) remain required before production release.

**Critical/High AB-04 blockers remaining:** **NONE.**

## 14. AB-05 Readiness and Final Decision

### AB-05 readiness: READY (authorization prerequisites met)

AB-05 dashboard and analytics work can rely on the following AB-04 guarantees:

- Every dashboard endpoint already has a domain-specific permission guard, and overview metrics are additionally filtered per domain permission.
- Financial analytics require `platform.billing.analytics.read`; health requires `platform.monitoring.read`; recent activity requires `platform.audit.read`; audit detail payloads require `platform.audit.details.read`.
- The BFF derives capability flags from `/auth/me` permissions and skips unauthorized requests; the UI does not fabricate restricted analytics.
- New AB-05 fields must preserve the same least-privilege rules: do not return billing amounts without `platform.billing.read`, audit details without `platform.audit.details.read`, or farm financial/owner metadata without the corresponding permission.
- New AB-05 routes must attach `requireAdminAuth` and `requireAdminPermission`; analytics queries must remain bounded and server-side.

This report does not begin or claim ownership of AB-05. It only confirms that the authorization foundation needed by AB-05 is in place.

### Final decision

- **AB-04 authorization gates:** **PASS** - catalog, role matrix, backend enforcement, object-level rules, field filtering, step-up, support-grant lifecycle, and actor separation are implemented and verified with negative tests.
- **AB-04 security test status:** **PASS** - AB-04 suite 8/8; auth 15/15; API 25/25; RBAC 172/172; operations 26/26; integration 9/9; rate-limit 1/1.
- **Admin Console production status:** **NOT PRODUCTION-READY** until the non-AB-04 UI, provider, and AB-03 deployment prerequisites are complete.
- **Phase boundary:** AB-04 stops here. AB-05 implementation is not started by this work.
