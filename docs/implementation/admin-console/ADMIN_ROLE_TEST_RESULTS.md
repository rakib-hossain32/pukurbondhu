# PukurBondhu Admin Console — Phase 12D Role Permission Test Results

> **AB-04 remediation update (2026-12-19):** This document is the historical Phase 12D snapshot (15 legacy `admin.*` permissions; FAIL 156/161). AB-04 now defines 40 `platform.*` permissions with deny-by-default mappings: SUPER_ADMIN 40, OPERATIONS_ADMIN 23, FINANCE_ADMIN 14, SUPPORT_AGENT 10, CONTENT_MANAGER 4. SUPPORT_AGENT has no grant request/approve/revoke permission and cannot self-grant; all five roles require MFA. The current RBAC audit passes **172/172**, and the AB-04 suite passes **8/8**. Use `ADMIN_RBAC_VERIFICATION.md` and `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md` for current matrices; the FAIL findings below are retained only as historical evidence.

**Test date:** 2026-12-18  
**Source of truth:** `backend/src/database/seed-rbac.ts` (`ADMIN_PERMISSIONS`, `ROLE_PERMISSION_MAP`)  
**Runtime enforcement:** `backend/src/common/guards/admin-auth.guard.ts`, `admin-permission.guard.ts`, `admin-support-access.guard.ts`  
**Overall RBAC result:** **FAIL — 161 checks: 156 passed, 5 policy failures (High 3, Medium 2)**

## 1. Administrative Roles and MFA Policy

| Role | Description | MFA required (current) | MFA policy result |
|---|---|---:|---|
| `SUPER_ADMIN` | Full authorized platform administration | Yes | PASS |
| `OPERATIONS_ADMIN` | Operational management without unrestricted security/financial administration | Yes | PASS |
| `FINANCE_ADMIN` | Subscription, payment, and financial reporting administration | Yes | PASS |
| `SUPPORT_AGENT` | Support tickets and explicitly authorized limited user assistance | **No** | **FAIL (`RBAC-POLICY-05`)** |
| `CONTENT_MANAGER` | Species and educational content management | **No** | **FAIL (`RBAC-POLICY-05`)** |

## 2. Configured Permission Matrix (15 permissions × 5 roles)

| Permission | SUPER | OPERATIONS | FINANCE | SUPPORT | CONTENT |
|---|:---:|:---:|:---:|:---:|:---:|
| `admin.dashboard.read` | Y | Y | Y | Y | Y |
| `admin.users.read` | Y | Y | – | Y | – |
| `admin.users.manage` | Y | Y | – | – | – |
| `admin.farms.read` | Y | Y | Y | Y | – |
| `admin.farms.support_inspect` | Y | Y | – | Y | – |
| `admin.subscriptions.read` | Y | Y | Y | – | – |
| `admin.subscriptions.manage` | Y | – | Y | – | – |
| `admin.content.manage` | Y | – | – | – | Y |
| `admin.support.manage` | Y | Y | – | Y | – |
| `admin.monitoring.read` | Y | Y | Y | – | – |
| `admin.config.manage` | Y | Y | – | – | – |
| `admin.staff.manage` | Y | – | – | – | – |
| `admin.audit.read` | Y | Y | Y | – | – |
| `admin.backup.read` | Y | Y | Y | – | – |
| `admin.backup.manage` | Y | – | – | – | – |

## 3. Endpoint × Role Matrix (31 endpoints × 5 roles)

The matrix was executed with five authenticated admin accounts against an isolated PGlite PostgreSQL database. Every matrix cell matched its expected HTTP status (**155/155 matrix status checks passed**). Cells marked **(policy risk)** are current behavior that is unsafe relative to least privilege and are covered by the policy failures below.

| Endpoint | SUPER_ADMIN | OPERATIONS_ADMIN | FINANCE_ADMIN | SUPPORT_AGENT | CONTENT_MANAGER |
|---|---|---|---|---|---|
| `GET /api/v1/admin/dashboard/overview?days=30&tz=Asia/Dhaka` | 200 | 200 | 200 | 200 | 200 |
| `GET /api/v1/admin/dashboard/subscription-analytics` | 200 (policy risk) | 200 (policy risk) | 200 (policy risk) | 200 (policy risk) | 200 (policy risk) |
| `GET /api/v1/admin/dashboard/system-health` | 200 (policy risk) | 200 (policy risk) | 200 (policy risk) | 200 (policy risk) | 200 (policy risk) |
| `GET /api/v1/admin/dashboard/recent-activities?limit=5` | 200 (policy risk) | 200 (policy risk) | 200 (policy risk) | 200 (policy risk) | 200 (policy risk) |
| `GET /api/v1/admin/users` | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 200 | 403 `ADMIN_PERMISSION_DENIED` |
| `PATCH /api/v1/admin/users/:userId/status` | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/users/deletion-requests` | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 200 | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/farms` | 200 | 200 | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/farms/:farmId/support-inspect` | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `SUPPORT_GRANT_REQUIRED` | 403 `ADMIN_PERMISSION_DENIED` |
| `POST /api/v1/admin/farms/:farmId/support-access-grants` | 201 | 201 | 403 `ADMIN_PERMISSION_DENIED` | **201 (policy risk)** | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/subscriptions` | 200 | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `PATCH /api/v1/admin/subscriptions/:farmId` | 200 | 403 `ADMIN_PERMISSION_DENIED` | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/content/species` | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 200 |
| `POST /api/v1/admin/content/species` | 201 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 201 |
| `POST /api/v1/admin/content/announcements` | 201 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 201 |
| `POST /api/v1/admin/content/campaigns` | 201 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 201 |
| `GET /api/v1/admin/support/tickets` | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 200 | 403 `ADMIN_PERMISSION_DENIED` |
| `POST /api/v1/admin/support/tickets` | 201 | 201 | 403 `ADMIN_PERMISSION_DENIED` | 201 | 403 `ADMIN_PERMISSION_DENIED` |
| `PATCH /api/v1/admin/support/tickets/:ticketId` | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 200 | 403 `ADMIN_PERMISSION_DENIED` |
| `POST /api/v1/admin/support/tickets/:ticketId/messages` | 201 | 201 | 403 `ADMIN_PERMISSION_DENIED` | 201 | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/monitoring/overview` | 200 | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/configuration/flags` | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `PUT /api/v1/admin/configuration/flags` | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/staff` | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/staff/roles` | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `POST /api/v1/admin/staff` | 201 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `PATCH /api/v1/admin/staff/:adminId/role` | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `PATCH /api/v1/admin/staff/:adminId/status` | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/audit-logs?pageSize=10` | 200 | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `GET /api/v1/admin/backup/status` | 200 | 200 | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |
| `POST /api/v1/admin/backup/trigger` | 200 | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` | 403 `ADMIN_PERMISSION_DENIED` |

## 4. Role-by-Role Assessment

### SUPER_ADMIN — PASS (with policy findings)

- All 31 endpoint calls allowed as expected.
- Full governance access verified: users, farms/grants, subscriptions, content, support, monitoring, configuration, staff lifecycle, audit logs, and backup trigger.
- Own-account self-suspension is blocked (403, `OPS-06`).
- No direct RBAC mismatch; inherits the cross-cutting MFA-token and self-grant policy risks.

### OPERATIONS_ADMIN — PASS (with policy findings)

- Allowed: dashboard, users read/manage, farms read/inspect, subscriptions read, support manage, monitoring, configuration flags, audit logs, backup read.
- Forbidden and verified 403: staff management, content management, backup trigger, subscription mutation.
- Note: OPERATIONS_ADMIN has `admin.subscriptions.read` and `admin.farms.support_inspect`; it can grant support access as an independent approver (intended), but the grant flow does not validate ticket-to-farm linkage.

### FINANCE_ADMIN — PASS (with policy findings)

- Allowed: dashboard, farms read, subscriptions read/manage, monitoring, audit logs, backup read.
- Forbidden and verified 403: users read/manage, support manage, content, configuration, staff, backup trigger, physical farm inspection.
- Subscription mutation persists and writes audit rows (`OPS-03`, `OPS-04`); dashboard MRR matches PostgreSQL (`INT-02`, `INT-03`).

### SUPPORT_AGENT — FAIL due to self-grant and dashboard leakage

- Allowed as expected: dashboard read, users read, farms read, support tickets read/create/update/reply, support-inspect permission (subject to a grant).
- Forbidden and verified 403: users manage, subscriptions read/manage, content, monitoring endpoint, configuration, staff, audit logs, backup.
- **Critical failure (`API-04`, `API-05`)**: SUPPORT_AGENT has `admin.support.manage`, which guards the support-access-grant route. The agent can self-grant and then inspect a farm (HTTP 201 then HTTP 200).
- **High policy failure (`RBAC-POLICY-02`)**: SUPPORT_AGENT can call `/dashboard/subscription-analytics` (HTTP 200, MRR/plan mix exposed) despite lacking `admin.subscriptions.read`.
- **High policy failure (`RBAC-POLICY-04` shares the recent-activities exposure)**: SUPPORT_AGENT also has `admin.dashboard.read`, which exposes the audit activities feed and system health without `admin.audit.read`/`admin.monitoring.read`.
- **Medium policy failure (`RBAC-POLICY-05`)**: role does not require MFA.
- **Medium privacy finding (`PRIV-03`)**: `GET /admin/farms` exposes subscription `plan` and `status` to SUPPORT_AGENT.

### CONTENT_MANAGER — FAIL due to dashboard leakage

- Allowed as expected: dashboard read, species list/upsert, announcements, campaigns.
- Forbidden and verified 403: users, farms, subscriptions, support, monitoring endpoint, configuration, staff, audit logs, backup.
- Content publishing workspace test passed: draft and published species persisted with publisher ID and 2 audit rows (`OPS-07`); maintenance announcement persisted (`OPS-08`).
- **High policy failure (`RBAC-POLICY-01`)**: `/dashboard/subscription-analytics` returned HTTP 200 with MRR/plan/status mix to CONTENT_MANAGER. Live verification confirmed `activeMrrBdt=747` in the BFF payload.
- **Medium policy failure (`RBAC-POLICY-03`)**: `/dashboard/system-health` returned HTTP 200 (DB healthy, backup state) without `admin.monitoring.read`.
- **High policy failure (`RBAC-POLICY-04`)**: `/dashboard/recent-activities` returned HTTP 200 with audit entries including `beforeJson`/`afterJson` and admin-account activity, bypassing `admin.audit.read`.
- **Medium policy failure (`RBAC-POLICY-05`)**: role does not require MFA.

## 5. Escalation and Audit Verification

| Check | Result | Evidence |
|---|---|---|
| Every permission-guard denial writes `PERMISSION_ESCALATION_ATTEMPT` with `result=DENIED` | **PASS** (`RBAC-AUDIT-01`) | 73 DENIED audit rows recorded for the 73 expected forbidden role/endpoint attempts |
| Direct forbidden endpoint calls return server-side 403 | PASS | All forbidden matrix cells returned 403 `ADMIN_PERMISSION_DENIED` |
| Unauthenticated admin APIs | PASS | 14/14 endpoints returned 401 (`API-01`) |
| Support grant requirement | PASS | No grant -> 403 `SUPPORT_GRANT_REQUIRED` (`API-03`); expired/revoked grant -> 403 (`API-06`, `PRIV-04`) |
| Support inspection reason header | PASS | Missing/short `x-support-reason` -> 403 `SUPPORT_REASON_REQUIRED` (`API-08`) |
| Audit logs immutable | PASS | Append-only SQL trigger rejects UPDATE; audit API is read-only (`API-24`) |

## 6. Failed RBAC Policy Tests (Complete List)

| ID | Severity | Test | Expected | Actual |
|---|---|---|---|---|
| `RBAC-POLICY-01` | High | CONTENT_MANAGER cannot obtain financial subscription analytics | 403 | HTTP 200; `activeMrrBdt=299`, `byPlan={"PRO":1}` (PGlite); live BFF `activeMrrBdt=747` |
| `RBAC-POLICY-02` | High | SUPPORT_AGENT cannot obtain financial subscription analytics | 403 | HTTP 200; `activeMrrBdt=299`, `byPlan={"PRO":1}` |
| `RBAC-POLICY-03` | Medium | CONTENT_MANAGER cannot obtain system health without monitoring permission | 403 | HTTP 200; `database=HEALTHY`, `backups=NOT_CONFIGURED` |
| `RBAC-POLICY-04` | High | Dashboard recent activities does not bypass `admin.audit.read` for CONTENT_MANAGER | 403 | HTTP 200; 50 activities, `beforeJson`/`afterJson` present, `ADMIN_STAFF_CREATED` visible |
| `RBAC-POLICY-05` | Medium | MFA mandatory for every administrative role | all 5 roles `requiresMfa=true` | `SUPPORT_AGENT=false`, `CONTENT_MANAGER=false` |

No matrix status mismatches occurred outside these policy/design checks; the failures are authorization-model defects rather than missing route guards.

## 7. Verdict

**FAIL.** Server-side route-level RBAC is broadly implemented and consistently logged, but the RBAC policy is not acceptable for production because SUPPORT_AGENT can self-grant farm access, CONTENT_MANAGER/SUPPORT_AGENT receive restricted dashboard data, and MFA is not mandatory for all admin roles.
