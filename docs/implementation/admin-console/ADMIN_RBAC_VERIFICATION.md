# PukurBondhu Admin Console — RBAC Verification Report

**Source of truth:** `backend/src/database/seed-rbac.ts` (`ADMIN_PERMISSIONS`, `ROLE_PERMISSION_MAP`)  
**Enforcement point:** `common/guards/admin-auth.guard.ts` + `common/guards/admin-permission.guard.ts` (server-side only)

## 1. Roles

| Role code | Name | MFA required |
|---|---|---|
| `SUPER_ADMIN` | Super Administrator | Yes |
| `OPERATIONS_ADMIN` | Operations Administrator | Yes |
| `FINANCE_ADMIN` | Finance & Billing Administrator | Yes |
| `SUPPORT_AGENT` | Customer Support Specialist | No |
| `CONTENT_MANAGER` | Aquaculture Content Manager | No |

## 2. Permission Matrix (15 permissions × 5 roles)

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

## 3. Enforcement Rules

1. **Authentication guard (`requireAdminAuth`)** — verifies JWT signature/audience (`pukurbondhu-admin`), `tokenType === "admin_access"`, session existence, token-hash equality, expiry, non-revocation, account `ACTIVE`, and MFA completion for roles with `requiresMfa` or enabled MFA.
2. **Permission guard (`requireAdminPermission`)** — checks `req.adminUser.permissions` (derived from DB role-permission rows on every request, not from the token). Denial writes `PERMISSION_ESCALATION_ATTEMPT` (`result=DENIED`) and returns 403 `ADMIN_PERMISSION_DENIED`.
3. **MFA challenge isolation** — tokens issued after password verification have `tokenType: "admin_mfa_challenge"`; protected routes reject them with 403 `MFA_VERIFICATION_REQUIRED`. Only `/mfa/enroll` and `/mfa/verify` accept them.
4. **Privilege-escalation guards (staff module)** — only an existing `SUPER_ADMIN` may create a `SUPER_ADMIN` or modify an account that is/has been `SUPER_ADMIN`; administrators cannot suspend their own account; role change/suspension revokes the target's active sessions inside the same transaction.
5. **Scoped data access** — support agents can only inspect a farm when a valid, unexpired `SupportAccessGrant` exists for that admin+farm and an `x-support-reason` header is supplied; inspection responses are finance/PII-redacted (`FINANCE_AND_OWNER_PII_REDACTED`).
6. **Frontend hiding is irrelevant** — every `/api/v1/admin/*` endpoint (except auth login/MFA) attaches `requireAdminAuth` and the required permission at the router layer; the admin UI does not yet implement auth, but backend access is already closed without a valid session and permission.

## 4. Verified Through Tests

| Verification | Test |
|---|---|
| All 5 roles authenticate; role-specific access allowed/denied (e.g. OPS cannot update subscriptions; FINANCE cannot manage staff; CONTENT cannot read users/audit; SUPPORT cannot read audit) | `tests/04-admin-rbac-audit-and-monitoring.test.ts` |
| Escalation attempt by SUPPORT creating SUPER_ADMIN → 403 and audited denial | `tests/04` |
| OPS modifying subscription → 403; FINANCE modifying subscription → 200 with audit | `tests/04` |
| Challenge token blocked from `/admin/dashboard/overview` (403) and revoked session blocked on `/admin/auth/me` (401) | `tests/03` |
| Cross-domain token rejection (mobile token on admin API → 401; admin token on mobile API → 401) | `tests/03` |
| Support agent without permission on content/config/backup → 403 (audited escalation attempts) | `tests/05` |
| Support farm inspection without grant → 403; with grant + reason → 200 redacted | `tests/04` |
| Staff list never exposes `passwordHash` / `secretEncrypted` | `tests/04` |

**Result:** All RBAC tests pass (`npm test`: 14 files / 33 tests).
