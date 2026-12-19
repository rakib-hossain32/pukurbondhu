# PukurBondhu Admin Console - Platform RBAC Verification (AB-04, AB-06, AB-10 current)

**Last updated:** 2026-12-19 (AB-10)
**Source of truth:** `backend/src/database/seed-rbac.ts` (`ADMIN_PERMISSIONS`, `ROLE_PERMISSION_MAP`)
**Enforcement:** `backend/src/modules/admin/auth/guards/admin-auth.guard.ts`, `admin-permission.guard.ts`, `admin-step-up.guard.ts`, and `backend/src/modules/admin/support/guards/admin-support-access.guard.ts`
**Scope boundary:** Platform Admin RBAC only. Mobile `FarmRole` authorization is a separate domain.

## 1. Roles and MFA Policy

All five administrative roles require MFA at login and in `requireAdminAuth`.

| Role code | Name | MFA required | Seeded permissions |
|---|---|---:|---:|
| `SUPER_ADMIN` | Super Administrator | Yes | 51 |
| `OPERATIONS_ADMIN` | Operations Administrator | Yes | 33 |
| `FINANCE_ADMIN` | Finance & Billing Administrator | Yes | 15 |
| `SUPPORT_AGENT` | Customer Support Specialist | Yes | 11 |
| `CONTENT_MANAGER` | Aquaculture Content Manager | Yes | 4 |

## 2. Permission Catalog and Role Matrix

Legend: `Y` = allowed; `-` = denied by default.

| Permission | SUPER | OPERATIONS | FINANCE | SUPPORT | CONTENT |
|---|:---:|:---:|:---:|:---:|:---:|
| `platform.dashboard.read` | Y | Y | Y | Y | Y |
| `platform.users.read` | Y | Y | - | Y | - |
| `platform.users.detail.read` | Y | Y | - | Y | - |
| `platform.users.verify` | Y | Y | - | - | - |
| `platform.users.suspend` | Y | Y | - | - | - |
| `platform.users.restore` | Y | Y | - | - | - |
| `platform.users.deletion.review` | Y | Y | - | - | - |
| `platform.users.sessions.read` | Y | Y | - | - | - |
| `platform.users.sessions.revoke` | Y | Y | - | - | - |
| `platform.users.activity.read` | Y | Y | - | - | - |
| `platform.farms.read` | Y | Y | Y | Y | - |
| `platform.farms.detail.read` | Y | Y | Y | - | - |
| `platform.farms.verify` | Y | Y | - | - | - |
| `platform.farms.status.manage` | Y | Y | - | - | - |
| `platform.farms.members.read` | Y | Y | - | - | - |
| `platform.farms.activity.read` | Y | Y | - | - | - |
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
| `platform.staff.security_events.read` | Y | - | - | - | - |
| `platform.audit.read` | Y | Y | Y | - | - |
| `platform.audit.details.read` | Y | - | - | - | - |
| `platform.backup.read` | Y | Y | Y | - | - |
| `platform.backup.manage` | Y | - | - | - | - |

Notes:

- `FINANCE_ADMIN` deliberately does not hold `platform.monitoring.read`, staff, user administration, support, content, or configuration management permissions.
- `FINANCE_ADMIN` may read field-filtered farm detail (`platform.farms.detail.read`) and subscription metadata, but receives no owner PII beyond masked fields and no membership/activity administration.
- `SUPPORT_AGENT` holds no subscription/billing, monitoring, configuration, staff, audit, content, farm-detail, or grant-request/approve/revoke permissions; farm access remains grant-bound support inspection.
- `CONTENT_MANAGER` holds only dashboard and content/notification permissions.
- Six billing-lifecycle permissions are seeded for concurrent billing-domain work; concurrent AB-07 now exposes `/api/v1/admin/billing/*` routes protected by `requireAdminPermission` and recent step-up for mutations. AB-04 did not own or audit those routes.
- AB-06 added 10 user/farm lifecycle permissions, bringing the catalog from 40 to 50; the current totals above reflect that update.
- AB-10 added `platform.staff.security_events.read`, bringing the catalog from 50 to 51; only `SUPER_ADMIN` holds it by default.

## 3. Enforcement Rules

1. **Authentication (`requireAdminAuth`)** - verifies JWT signature, issuer, audience, `tokenType === "admin_access"`, session existence, token-hash equality, expiry, non-revocation, account `ACTIVE`, and MFA completion.
2. **Permission guard (`requireAdminPermission`)** - checks `req.adminUser.permissions`, loaded from PostgreSQL role-permission rows on every request. Client headers/body claims are ignored. Denials write `PERMISSION_ESCALATION_ATTEMPT` (`result=DENIED`) and return 403 `ADMIN_PERMISSION_DENIED`.
3. **Step-up guard (`requireRecentAdminStepUp`)** - sensitive mutations and support inspection require a step-up verification within 10 minutes; stale sessions receive 403 `STEP_UP_REQUIRED`.
4. **Support grant enforcement** - every farm inspection, including `SUPER_ADMIN`, requires an approved, unexpired, unrevoked, ticket-bound grant for the exact admin + farm, an active ticket for that farm, recent step-up, and `x-support-reason` (minimum 8 characters).
5. **Actor separation** - requesters cannot approve their own grants; targets cannot approve their own grants; target admins must be active and hold `platform.support.inspect`. Database CHECK constraints mirror approved-grant separation.
6. **Staff privilege ceiling** - only a `SUPER_ADMIN` can create or modify a `SUPER_ADMIN`; a role can only be assigned when all its permissions are held by the actor; self role changes, self permission edits, and self-suspension are blocked; the last active `SUPER_ADMIN` cannot be demoted or suspended; role changes, role-permission changes, and suspensions revoke affected sessions transactionally; the `SUPER_ADMIN` role permissions cannot be edited through the API.
7. **Field-level least privilege** - dashboard metric groups, farm subscription metadata, subscription prices/history, audit `beforeJson`/`afterJson`, and internal ticket notes are omitted unless the caller has the corresponding permission.
8. **Frontend defense in depth** - the BFF skips calls the actor cannot make and the UI hides inaccessible sections/navigation. Frontend visibility is never the authorization boundary.

## 4. Verified Through Tests

| Verification | Test / result |
|---|---|
| 51-permission catalog, role mappings, universal MFA, FarmRole isolation | `tests/10-ab04-platform-rbac-authorization.test.ts` - PASS |
| All five roles allowed/denied on sensitive read surfaces | AB-04 suite + `phase12d-rbac-matrix-audit.ts` (172/172) - PASS |
| Self-grant, self-approval, target approval, wrong-farm ticket, closed ticket, expired/revoked grant | AB-04 suite - PASS |
| Least-privilege dashboard/farm/subscription/audit field filtering | AB-04 suite + RBAC policy checks - PASS |
| Staff privilege escalation, SUPER_ADMIN protection, self-suspension, session revocation | AB-04 suite - PASS |
| Deleted-user immutability, membership anonymization, forged claims, token separation, logout reuse | AB-04 suite - PASS |
| AB-06 user/farm allow-deny matrix, field filtering, verification, sessions, deletion transaction, farm lifecycle and activity | `tests/13-ab06-user-farm-management.test.ts` - 8/8 PASS |
| AB-10 staff governance, role-permission governance, security-event RBAC/detail gating, audit redaction/rollback, append-only | `tests/15-ab10-staff-governance-and-audit.test.ts` - 8/8 PASS |
| Authentication/session negative tests | `phase12d-run-audit.ts auth --strict` (15/15) - PASS |
| API security negative tests | `phase12d-run-audit.ts api --strict` (25/25) - PASS |
| Operations/privacy checks | `phase12d-run-audit.ts operations --strict` (26/26) - PASS |
| Integration and rate-limit checks | `phase12d-integration-audit.ts` (9/9), `phase12d-rate-limit-audit.ts` (1/1) - PASS |
| Full backend regression | 26 test files, 113 tests - PASS (includes concurrent AB-08 suite) |

**Current RBAC result:** **PASS** for AB-04, AB-06, and AB-10 authorization scope. Full AB-10 details are in `AB-10_STAFF_GOVERNANCE_AND_AUDIT_REPORT.md`; AB-06 details are in `AB-06_USER_AND_FARM_MANAGEMENT_REPORT.md`; AB-04 details and residual release blockers are in `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md`.
