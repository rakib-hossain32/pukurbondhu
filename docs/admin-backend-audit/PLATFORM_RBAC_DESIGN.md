# PukurBondhu - Platform RBAC Design

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Target authorization model for the Web Admin Console
**Mode:** Design proposal only. No permission, seed, guard, route, or schema was changed.

> **Implementation note (AB-04, 2026-12-19):** This AB-01 document is the original target design. Its core model was implemented by AB-04: 40 `platform.*` permissions, five role mappings, deny-by-default backend guards, field filtering, staff privilege ceilings, and the independently approved ticket-bound support-grant lifecycle. Legacy `admin.*` codes and pre-AB-04 findings below describe the starting state, not current behavior. See `docs/implementation/admin-console/AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md` and `ADMIN_RBAC_VERIFICATION.md`.

## 1. Current State

### 1.1 Verified Authorization Model

Platform administration uses separate tables from mobile farm roles:

- `AdminRole`, `AdminPermission`, `AdminRolePermission`, `AdminAccount`, `AdminMFA`, `AdminSession`, `AdminAuditLog` in `backend/prisma/schema.prisma:1013-1137`.
- Mobile farm roles remain `FarmRole` (`OWNER`, `MANAGER`, `WORKER`, `ACCOUNTANT`) enforced by `backend/src/common/guards/farm-scope.guard.ts` and `farm-scope.repository.ts`.
- Admin permissions are loaded from the database in `backend/src/common/guards/admin-auth.guard.ts` and attached to `req.adminUser.permissions`.
- Deny-by-default enforcement is in `backend/src/common/guards/admin-permission.guard.ts`; denials write `PERMISSION_ESCALATION_ATTEMPT`.

Seeded permissions (`backend/src/database/seed-rbac.ts:4-20`, 15 total):

`admin.dashboard.read`, `admin.users.read`, `admin.users.manage`, `admin.farms.read`, `admin.farms.support_inspect`, `admin.subscriptions.read`, `admin.subscriptions.manage`, `admin.content.manage`, `admin.support.manage`, `admin.monitoring.read`, `admin.config.manage`, `admin.staff.manage`, `admin.audit.read`, `admin.backup.read`, `admin.backup.manage`.

Seeded roles (`seed-rbac.ts:22-78`):

| Role | MFA required | Permission count | Key current grants |
|---|---:|---:|---|
| `SUPER_ADMIN` | Yes | 15 | All permissions |
| `OPERATIONS_ADMIN` | Yes | 11 | Dashboard, users, farms, support, subscriptions read, monitoring, config, audit, backup read |
| `FINANCE_ADMIN` | Yes | 7 | Dashboard, farms read, subscriptions read/manage, monitoring, audit, backup read |
| `SUPPORT_AGENT` | No | 5 | Dashboard, users read, farms read, support inspect, support manage |
| `CONTENT_MANAGER` | No | 2 | Dashboard, content manage |

### 1.2 Verified RBAC Defects

| ID | Priority | Defect | Evidence |
|---|---|---|---|
| `AB-RBAC-01` | P0 | `SUPPORT_AGENT` holds `admin.support.manage` and can create a grant for itself, then inspect the farm | `farms.routes.ts:23-36`; `farms.service.ts:32-78`; `seed-rbac.ts:64-76`; `API-04`/`API-05` |
| `AB-RBAC-02` | P1 | All six dashboard endpoints require only `admin.dashboard.read`; finance, health, and audit data leak to Content/Support roles | `dashboard.routes.ts:10-35`; `RBAC-POLICY-01/02/03/04` |
| `AB-RBAC-03` | P1 | `recent-activities` exposes audit `beforeJson`/`afterJson` without `admin.audit.read` | `dashboard.routes.ts:33-37`; `dashboard.service.ts`; `RBAC-POLICY-04` |
| `AB-RBAC-04` | P1 | `SUPPORT_AGENT` farm list exposes subscription plan/status without subscription read permission | `farms.repository.ts`; `PRIV-03` |
| `AB-RBAC-05` | P1 | Sensitive roles `SUPPORT_AGENT` and `CONTENT_MANAGER` do not require MFA | `seed-rbac.ts:64-77`; `admin-auth.guard.ts:83-90` |
| `AB-RBAC-06` | P2 | No permission or role CRUD API; permissions are fixed seed data and `admin.staff.manage` is all-or-nothing | `staff.routes.ts`; `seed-rbac.ts` |
| `AB-RBAC-07` | P2 | No step-up verification for grants, config, backup trigger, staff changes, or future refunds | `admin-auth.guard.ts`; route files |
| `AB-RBAC-08` | P2 | Support grant lacks self-grant, self-approval, ticket-farm binding, and revocation controls | `farms.service.ts:32-78`; `admin-support-access.guard.ts:46-77` |

## 2. Target Authorization Principles

1. **Deny by default.** Every Admin route declares an explicit permission; no route is protected only by authentication.
2. **Separate platform and farm domains.** Platform permissions use a `platform.*` namespace (or clearly documented resource namespaces) and never reuse mobile `FarmRole` semantics. Mobile farm RBAC remains unchanged.
3. **Granular resource-action permissions.** Avoid broad `*.manage` codes where verify, suspend, publish, refund, approve, or read have different risk.
4. **Object-level authorization is mandatory.** A permission grants capability, not automatic access to every object. Support inspection additionally requires a valid grant and reason. Future farm verification/refund actions must check object state and actor separation.
5. **Four-eyes controls for high-risk actions.** Support access grant request/approval/use and refund request/approval must be separated where feasible; an actor cannot approve their own request.
6. **MFA for all platform accounts.** Every Admin account should require MFA; sensitive actions additionally require recent step-up authentication.
7. **Sensitive field-level scoping.** Permissions control fields as well as endpoints: raw phone, owner PII, billing amounts, audit before/after, and system health are separate capabilities.
8. **Audit every privileged decision.** Permission changes, grant lifecycle, role changes, config changes, and future refunds must be auditable with actor, reason, and before/after.
9. **Frontend checks are UX only.** Backend enforcement is authoritative.
10. **No hidden privilege escalation.** Staff cannot create or assign a role/permission set greater than their own effective privileges, and cannot alter their own role/status.

## 3. Proposed Permission Catalog

This is a target catalog. Existing `admin.*` codes can be retained as temporary aliases during migration.

### 3.1 Identity and Users

| Permission | Purpose |
|---|---|
| `platform.users.read` | View masked user list and basic profile summary |
| `platform.users.detail.read` | View user detail with controlled PII masking |
| `platform.users.verify` | Record verification decision and evidence |
| `platform.users.suspend` | Suspend an active user and revoke sessions |
| `platform.users.restore` | Restore a suspended user; never restore `DELETED` without a separate erasure exception workflow |
| `platform.users.deletion.review` | Approve/reject/execute deletion requests under retention policy |
| `platform.users.sessions.read` | View a user's active sessions |
| `platform.users.sessions.revoke` | Revoke selected user sessions |
| `platform.users.activity.read` | View user-scoped activity/audit history |

### 3.2 Farms and Support Access

| Permission | Purpose |
|---|---|
| `platform.farms.read` | View farm registry without financial or owner-sensitive fields |
| `platform.farms.detail.read` | View farm detail, owner/member summary, subscription summary subject to field scopes |
| `platform.farms.verify` | Verify farm records and evidence |
| `platform.farms.status.manage` | Change farm lifecycle status under policy |
| `platform.farms.members.read` | View farm member/role details with PII masking |
| `platform.farms.activity.read` | View farm-scoped activity history |
| `platform.support.grant.request` | Request time-limited support access for a named farm/ticket |
| `platform.support.grant.approve` | Approve or reject another actor's grant request |
| `platform.support.grant.revoke` | Revoke an active grant before expiry |
| `platform.support.inspect` | Use an approved active grant for redacted operational inspection |

### 3.3 Subscriptions, Billing, and Finance

| Permission | Purpose |
|---|---|
| `platform.subscriptions.read` | View subscription list/detail/status |
| `platform.subscriptions.manage` | Change plan/status/end date under entitlement rules |
| `platform.plans.manage` | Manage plan catalog, pricing versions, and entitlements |
| `platform.billing.read` | View payment, invoice, refund, and reconciliation data |
| `platform.billing.reconcile` | Resolve payment/reconciliation mismatches |
| `platform.billing.refund.request` | Request a refund |
| `platform.billing.refund.approve` | Approve/execute a refund (not the requester) |
| `platform.billing.analytics.read` | View recognized revenue, collections, refunds, outstanding balances |

### 3.4 Content and Notifications

| Permission | Purpose |
|---|---|
| `platform.content.read` | View drafts, published content, and version history |
| `platform.content.draft.manage` | Create/edit drafts for species, guides, announcements, references |
| `platform.content.review` | Review and approve/reject submitted content |
| `platform.content.publish` | Publish approved content |
| `platform.content.archive` | Archive/unpublish content |
| `platform.reference.water.manage` | Manage water-quality reference ranges |
| `platform.reference.feed.manage` | Manage feed categories/reference data |
| `platform.notifications.read` | View campaigns, templates, schedules, delivery status |
| `platform.notifications.templates.manage` | Create/edit notification templates |
| `platform.notifications.audience.preview` | Preview audience size/selection |
| `platform.notifications.send` | Send or schedule notifications |
| `platform.notifications.retry` | Retry failed deliveries |

### 3.5 Support Tickets

| Permission | Purpose |
|---|---|
| `platform.support.tickets.read` | View ticket list/detail/messages |
| `platform.support.tickets.create` | Create ticket on behalf of a user/farm |
| `platform.support.tickets.assign` | Assign/reassign to an active support staff member |
| `platform.support.tickets.update` | Change priority/status/CSAT |
| `platform.support.tickets.reply` | Send public reply |
| `platform.support.tickets.notes` | Add internal notes |
| `platform.support.audit.read` | View support-scoped audit history |

### 3.6 Monitoring, Security, and Governance

| Permission | Purpose |
|---|---|
| `platform.monitoring.read` | View API/DB health and safe operational metrics |
| `platform.monitoring.errors.read` | View system error groups/events without secrets |
| `platform.monitoring.jobs.read` | View background job status/failures |
| `platform.monitoring.integrations.read` | View live integration health (no credentials) |
| `platform.staff.read` | View Admin staff directory |
| `platform.staff.manage` | Create/suspend/reactivate staff and assign roles within actor privilege ceiling |
| `platform.staff.roles.manage` | Create/edit roles and permission mappings |
| `platform.staff.security_events.read` | View security event feed |
| `platform.config.read` | View non-secret configuration and feature flags |
| `platform.config.manage` | Change feature flags/settings under change control |
| `platform.audit.read` | Read audit logs with field-level redaction |
| `platform.audit.export` | Export audit logs under approval/watermark |
| `platform.backup.read` | View backup status/history |
| `platform.backup.manage` | Trigger backup/retention operations |
| `platform.backup.restore` | Restore from backup under four-eyes approval |

## 4. Proposed Role Matrix

Role categories are proposals aligned to the AB-01 brief. Permissions should be assigned through a reviewed role-permission mapping, not hardcoded in routes.

| Capability group | SUPER_ADMIN | PLATFORM_ADMIN | OPERATIONS_ADMIN | SUPPORT_ADMIN | CONTENT_ADMIN | FINANCE_ADMIN | READ_ONLY_ADMIN |
|---|---:|---:|---:|---:|---:|---:|---:|
| Dashboard summary (masked, no finance/health) | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| User read / detail | Yes | Yes | Yes | Masked read | No | No | Masked read |
| User verify / suspend / restore | Yes | Yes | Yes | Suspend only if policy allows | No | No | No |
| User deletion review | Yes | Yes | Yes | No | No | No | No |
| Farm read / detail | Yes | Yes | Yes | Masked read | No | Subscription summary | Masked read |
| Farm verify / status / members / activity | Yes | Yes | Yes | No | No | No | No |
| Support grant request | Yes | Yes | Yes | Yes | No | No | No |
| Support grant approve / revoke | Yes | Yes | Yes | No (cannot approve own) | No | No | No |
| Support inspect (with approved grant + reason) | Yes | Yes | Yes | Yes | No | No | No |
| Subscriptions read / manage | Yes | Yes | Read | No | No | Yes | Read |
| Plans / billing / reconciliation | Yes | Yes | No | No | No | Yes | Read only |
| Refund request | Yes | Yes | No | No | No | Yes | No |
| Refund approve (four-eyes) | Yes | Yes | No | No | No | Yes, not requester | No |
| Content read/draft/review/publish/archive | Yes | Yes | Read | No | Yes | No | Read published |
| Notifications templates/send/retry | Yes | Yes | Send with approval | No | Yes | No | Read |
| Support tickets read/update/reply/notes | Yes | Yes | Yes | Yes | No | No | Read |
| Support ticket assignment | Yes | Yes | Yes | Yes, within support team | No | No | No |
| Monitoring health/errors/jobs/integrations | Yes | Yes | Yes | No | No | No | Summary only |
| Staff read / manage / roles / permissions | Yes | Read + limited manage | No | No | No | No | No |
| Config read / manage | Yes | Yes | Yes (scoped) | No | Content flags only | Billing flags only | Read |
| Audit read / export | Yes | Yes | Yes | Support-scoped only | Content-scoped only | Finance-scoped only | Read masked |
| Backup read / trigger / restore | Yes | Yes | Read | No | No | Read | Read |

Notes:

- `SUPER_ADMIN` is powerful but still subject to four-eyes separation for self-approval and step-up verification for high-risk actions.
- `SUPPORT_ADMIN` is the renamed/successor concept for the current `SUPPORT_AGENT`. It must not be able to self-grant or self-approve farm access.
- `CONTENT_ADMIN` replaces `CONTENT_MANAGER` conceptually but remains a platform role; its content scope does not grant access to users, farms, finance, or audit.
- `READ_ONLY_ADMIN` receives masked, non-financial, non-health summaries; audit before/after values are redacted unless explicitly granted.
- All platform roles require MFA; high-risk actions require recent step-up authentication (for example, re-verify TOTP within the last 10 minutes).

## 5. Object-Level and Tenant-Isolation Controls

### 5.1 Farm Support Access Lifecycle

1. Requester submits a grant request with `farmId`, `ticketId`, `targetAdminId`, `reason`, and bounded `durationMinutes` (for example 15-240 minutes).
2. Server validates: farm exists; ticket exists, belongs to the same farm, and is open/in progress; target admin is active and has `platform.support.inspect`; requester has `platform.support.grant.request`.
3. Approver with `platform.support.grant.approve` must be a different Admin from the requester and target; approver cannot be the target if policy requires independent approval.
4. Only approved, unrevoked, unexpired grants authorize inspection. Every use requires `x-support-reason` and is audited.
5. `platform.support.grant.revoke` can revoke immediately; revocation is audited and takes effect on the next request.
6. Support inspection returns only the redacted operational view; owner/finance PII remains masked unless a separate field-level permission exists.

Current code does not enforce steps 2-5 (`farms.service.ts:32-78`; `admin-support-access.guard.ts:46-77`).

### 5.2 Global Admin Reads

Platform admins can read across farms by design, but object-level rules still apply:

- User and farm list endpoints must mask PII and omit financial fields unless the caller has the matching field permission.
- User/farm detail endpoints must return scoped DTOs; no raw Prisma records.
- Audit reads must redact before/after values unless the caller has `platform.audit.read` plus the relevant domain read scope.
- Export operations require `platform.audit.export`, reason, and audit trail.
- No Admin endpoint may accept a client-supplied role, permission set, or `isAdmin` flag.

### 5.3 Mobile Farm RBAC Boundary

The existing mobile farm guard (`farm-scope.guard.ts`) remains the authority for farm owner/member/worker/accountant access. Platform permissions must never be accepted as mobile farm roles and vice versa. Shared tables do not imply shared authorization.

## 6. Migration From the Current 15 Permissions

### 6.1 Compatibility Mapping

| Current permission | Temporary compatibility behavior | Target permissions |
|---|---|---|
| `admin.dashboard.read` | Split by data domain; temporarily keep for basic summary only | `platform.monitoring.read` (health), `platform.subscriptions.read`/`platform.billing.analytics.read` (finance), `platform.audit.read` (activity), basic summary permission |
| `admin.users.read` | Keep until detail endpoint exists | `platform.users.read`, `platform.users.detail.read`, `platform.users.activity.read` |
| `admin.users.manage` | Split state-changing actions | `platform.users.verify`, `platform.users.suspend`, `platform.users.restore`, `platform.users.deletion.review` |
| `admin.farms.read` | Mask subscription fields | `platform.farms.read`, `platform.farms.detail.read` |
| `admin.farms.support_inspect` | Must require approved grant | `platform.support.inspect` |
| `admin.subscriptions.read` | Keep | `platform.subscriptions.read` |
| `admin.subscriptions.manage` | Keep, add plan/status rules | `platform.subscriptions.manage` |
| `admin.content.manage` | Split by lifecycle | `platform.content.draft.manage`, `platform.content.review`, `platform.content.publish`, `platform.content.archive`, `platform.notifications.send` |
| `admin.support.manage` | Split grant and ticket authority | `platform.support.tickets.*`, `platform.support.grant.request`, `platform.support.grant.approve`, `platform.support.grant.revoke` |
| `admin.monitoring.read` | Keep for safe metrics | `platform.monitoring.read` |
| `admin.config.manage` | Split read/manage | `platform.config.read`, `platform.config.manage` |
| `admin.staff.manage` | Split staff and role governance | `platform.staff.read`, `platform.staff.manage`, `platform.staff.roles.manage` |
| `admin.audit.read` | Keep with field redaction | `platform.audit.read` |
| `admin.backup.read` | Keep | `platform.backup.read` |
| `admin.backup.manage` | Keep, require step-up | `platform.backup.manage`, `platform.backup.restore` |

### 6.2 Rollout Sequence (No Implementation in AB-01)

1. Seed the new permission catalog and target roles alongside legacy codes.
2. Add a compatibility resolver that maps legacy codes to new codes only during the transition, with explicit tests.
3. Update route guards module by module: auth/dashboard, users, farms/support, subscriptions, content/notifications, monitoring/config/staff/audit/backup.
4. Remove `admin.support.manage` from `SUPPORT_AGENT` immediately as a stop-the-line fix; require grant approval by a different actor.
5. Enable MFA for all platform roles and add step-up assertions to high-risk endpoints.
6. Remove legacy permissions after all Admin routes and tests use the new catalog.

### 6.3 Verification Plan

- Role-permission matrix tests for all roles and every protected route (allow and deny cases).
- Negative tests: self-grant, self-approval, revoked grant, expired grant, wrong farm/ticket, missing reason, deleted user restore, cross-role dashboard leakage.
- Audit assertions: actor, action, target, reason, requestId, before/after redaction, denied attempts.
- Migration tests: legacy permission resolution, no escalation via staff endpoints, no route left with only authentication.

## 7. RBAC Verdict

Current RBAC is **partially implemented and not production-safe**. The separation of Admin and mobile role tables is sound, but the permission granularity, support grant lifecycle, dashboard scoping, MFA policy, and object-level controls fail the AB-01 requirements. The target design above preserves the existing modular monolith and mobile RBAC while closing the verified P0/P1 gaps.


