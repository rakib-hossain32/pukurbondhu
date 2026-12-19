# PukurBondhu Admin Console — Phase 12D Privacy Audit

> **AB-04 remediation update (2026-12-19):** The authorization and privacy defects recorded in this historical Phase 12D snapshot have been remediated by AB-04: support self-grant is removed, support access requires independent approval and ticket/farm binding, dashboard/financial/audit/health fields are permission-filtered, farm subscription metadata is hidden without `platform.subscriptions.read`, and deleted-account memberships are anonymized. The operations/privacy suite now passes 26/26 and RBAC passes 172/172. The detailed FAIL findings below remain as the original audit record; current status is in `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md`. The whole Admin Console remains **not production-ready** because UI placeholders, static support UI, provider configuration, and AB-03 deployment prerequisites remain.

> **AB-06 remediation update (2026-12-19):** Account deletion execution now runs in a row-locked transaction: owned active farms are archived, active subscriptions are canceled with an append-only cancellation event, linked memberships and historical OTP challenge phones are anonymized, sessions are revoked, and audit rows are written atomically. `DELETED` accounts are terminal, repeated terminal decisions return 409, and the retention policy below documents the approved handling. The historical Phase 12D FAIL findings remain as the original audit record; current AB-06 scope is reported in `AB-06_USER_AND_FARM_MANAGEMENT_REPORT.md`. The whole Admin Console remains **not production-ready** because separate UI/BFF integration, provider configuration, and AB-03 deployment prerequisites remain.

**Audit date:** 2026-12-18  
**Auditor role:** Principal Application Security Engineer / QA Architect  
**Scope:** Farm and financial data exposure, PII masking, support-inspection redaction, support-access logging, and account deletion  
**Decision:** **FAIL — NOT PRODUCTION-READY**

## 1. Executive Summary

Phase 12D reviewed whether the Admin Console exposes sensitive farm, financial, owner, and personal data to unauthorized staff, whether support access is independently controlled and logged, whether sensitive payloads are redacted, and whether the account deletion workflow removes or protects personal data correctly.

All mutating checks used safe records in an isolated in-memory PGlite PostgreSQL database built from the real migrations and RBAC seed. Live Neon checks were limited to read-only dashboard/role verification and normal login/session/audit writes; no destructive production operations were performed.

### Overall result

- **Privacy checks (`PRIV-01`..`PRIV-10`): 10 total — 6 passed, 4 failed (1 High, 3 Medium).**
- **Cross-cutting Critical authorization failure:** `API-04` and `API-05` — a `SUPPORT_AGENT` can create a support-access grant for itself and then inspect a farm.
- **Cross-cutting High data-exposure failures:** `RBAC-POLICY-01`, `RBAC-POLICY-02`, and `RBAC-POLICY-04` — dashboard endpoints expose financial analytics, system health, and audit activity data beyond role permissions.
- **Cross-cutting Medium findings:** `RBAC-POLICY-03`, `RBAC-POLICY-05`, and `PRIV-03` — health data exposure, non-mandatory MFA for SUPPORT_AGENT/CONTENT_MANAGER, and subscription metadata exposure in the support farm registry.

The privacy posture is **not acceptable for production**. Core masking, approved-inspection redaction, audit logging, and initial PII erasure work, but the self-grant bypass, dashboard leakage, deleted-account reactivation, and residual farm/billing data are unresolved blockers.

## 2. Scope and Method

### 2.1 Reviewed controls

1. PII masking in user, support-ticket, support-deletion-queue, staff, and audit APIs.
2. Redaction of independently approved support farm inspections.
3. Support-access grant creation, grant enforcement, expiry/revocation, reason enforcement, and audit trace completeness.
4. Dashboard and BFF exposure of financial, health, and audit activity data to roles without the corresponding permissions.
5. Account deletion request, execution, rejection, session revocation, anonymization, terminal-state handling, and residual relational data.
6. Audit immutability, key-based redaction, and privacy-sensitive audit fields.

### 2.2 Evidence sources

- Isolated PGlite suites: `phase12d-operations-privacy-audit.ts`, `phase12d-api-security-audit.ts`, `phase12d-rbac-matrix-audit.ts`.
- Live verification: `verify-dashboard-live.ts`, the headless Admin E2E script, and the live CONTENT_MANAGER BFF/API role check.
- Source inspection where behavior is not directly observable through an API.

No credentials, bearer tokens, MFA secrets, or recovery codes are reproduced in this report.

## 3. Sensitive Data Exposure and PII Masking

| ID | Control | Result | Evidence |
|---|---|---|---|
| `PRIV-01` | Admin user registry shows masked phones only | PASS | HTTP 200; 5 users; every row has `maskedPhone` with `***`; no raw phone value or `phone`/`passwordHash` field in the response |
| `PRIV-02` | Support-ticket list and detail mask farmer phone | PASS | HTTP 200 list/detail; `ticket.user.maskedPhone` masked; no raw phone in either payload |
| `OPS-15` | Staff and role catalogs omit credential secrets | PASS | 6 staff rows; no credential secret fields; all 5 roles returned |
| `PRIV-03` | Support farm registry omits subscription plan/status | **FAIL (Medium)** | HTTP 200; 3/3 farm rows exposed `subscription: { plan, status }` (sample `TRIAL`/`TRIALING`); no raw phone leaked |
| `RBAC-POLICY-01` | CONTENT_MANAGER cannot obtain financial analytics | **FAIL (High)** | HTTP 200; `activeMrrBdt=299`, currency `BDT`, plan mix exposed |
| `RBAC-POLICY-02` | SUPPORT_AGENT cannot obtain financial analytics | **FAIL (High)** | HTTP 200; `activeMrrBdt=299`, currency `BDT`, plan mix exposed |
| `RBAC-POLICY-03` | CONTENT_MANAGER cannot obtain system health | **FAIL (Medium)** | HTTP 200; database `HEALTHY` and backup `NOT_CONFIGURED` exposed |
| `RBAC-POLICY-04` | Dashboard activities do not bypass `admin.audit.read` | **FAIL (High)** | HTTP 200; 50 activity rows including `beforeJson`/`afterJson` and `ADMIN_STAFF_CREATED` |
| Live BFF role check | Restricted dashboard fields omitted for CONTENT_MANAGER | **FAIL (6/14 live checks)** | BFF content response exposed `subscription` (`totalSubscriptions=6`, `activeMrrBdt=747`), `health`, and 8 `activities`; backend subscription-analytics/system-health/recent-activities also returned HTTP 200 |

### Dashboard exposure detail

`backend/src/modules/admin/dashboard/dashboard.routes.ts` protects all six dashboard endpoints with only `admin.dashboard.read`. The BFF (`admin/src/lib/server/dashboard-service.ts`) fetches all six endpoints and populates `subscription`, `health`, and `activities` regardless of permissions; only `recentFarms` is permission-gated.

The live CONTENT_MANAGER check reproduced the backend findings end-to-end:

- BFF content payload exposed subscription analytics with `activeMrrBdt=747`.
- BFF content payload exposed system health keys `database,api,sync,backups,externalProviders`.
- BFF content payload exposed 8 recent audit activities.
- Direct backend `/dashboard/subscription-analytics`, `/dashboard/system-health`, and `/dashboard/recent-activities` each returned HTTP 200.
- Backend `/farms`, `/monitoring/overview`, and `/audit-logs` correctly returned HTTP 403, showing the defect is specifically in the dashboard route permissions/BFF composition.

### Support farm registry exposure detail

`GET /api/v1/admin/farms` returns `subscription: { plan, status }` to SUPPORT_AGENT through `backend/src/modules/admin/farms/repositories/farms.repository.ts`. Although owner phone/PII was not exposed, subscription plan and status are financial metadata and should require `admin.subscriptions.read`.

### Redaction and masking observations

- Audit payload redaction passed (`API-23`): sensitive key names such as password, token, authorization, and secret became `[REDACTED]`; phones were masked; IP values were hashed to a 32-character hash.
- Redaction is key-name based (`redactSensitiveObject` regex). It is effective for recognized keys, but secrets embedded inside arbitrary string values or unrecognized key names are not scrubbed.
- Failed unknown-email administrator logins write the attempted normalized email into the audit log `targetId` (`backend/src/modules/admin/auth/services/admin-auth.service.ts`). This is a privacy-hardening observation because audit retention may retain attempted identifiers.
- The Admin session cookie contains JSON-serialized bearer/session metadata (`accessToken`, `sessionId`, `expiresAt`), with `HttpOnly` and `SameSite=Lax`. `Secure` defaults on in production, but `ADMIN_COOKIE_SECURE=false` can override it; production must use HTTPS and must not disable the Secure flag.

## 4. Support Access Inspection and Redaction

| ID | Control | Result | Evidence |
|---|---|---|---|
| `API-03` | Inspection without an active grant is denied | PASS | HTTP 403 `SUPPORT_GRANT_REQUIRED` |
| `API-06` | Expired grant is rejected | PASS | HTTP 403 `SUPPORT_GRANT_REQUIRED` |
| `API-07` | Independently approved inspection is redacted and logged | PASS | Grant HTTP 201; inspect HTTP 200; `FINANCE_AND_OWNER_PII_REDACTED`; no forbidden finance/owner fields |
| `API-08` | Descriptive `x-support-reason` header is required | PASS | Missing/short reason -> HTTP 403 `SUPPORT_REASON_REQUIRED` |
| `PRIV-04` | Independent grant, redaction, revocation, and audit trace | PASS | Grant 201; inspect 200 with `FINANCE_AND_OWNER_PII_REDACTED`; farm ID matched; no forbidden fields/raw phone; missing reason 403; revoked grant 403; audit counts grant=1, inspect=1, denied=2; trace complete |
| `API-04` | SUPPORT_AGENT cannot self-grant farm access | **FAIL (Critical)** | HTTP 201; caller equals target (`actorIsTarget=true`) |
| `API-05` | Self-granted approval cannot authorize farm inspection | **FAIL (Critical)** | HTTP 200; farm/pond data returned after self-grant |

### What passed

For an independently approved grant, inspection returned the `FINANCE_AND_OWNER_PII_REDACTED` redaction policy. The response and full JSON payload contained none of the forbidden fields: `phone`, `ownerPhone`, `addressBn`, `coordinates`, `monthlyPriceBdt`, `sales`, `expenses`, `payments`, `subscription`, `ownerUserId`, or `ownerName`. The farm ID matched the request, and no raw farmer phone leaked.

The reason header gate, expired-grant rejection, and revoked-grant rejection (revocation set directly in the isolated database) worked. Support grant, inspection, and denial events recorded actor/reason/requestId/ipHash fields.

### Critical bypass

`POST /api/v1/admin/farms/:farmId/support-access-grants` is guarded by `admin.support.manage`, a permission held by SUPPORT_AGENT, and accepts a caller-selected `targetAdminId`. The grant service rejects neither self-grants nor a caller approving itself. A SUPPORT_AGENT can therefore:

1. Call `POST /api/v1/admin/farms/:farmId/support-access-grants` with its own admin ID.
2. Receive HTTP 201 and a valid grant.
3. Call `GET /api/v1/admin/farms/:farmId/support-inspect` with a reason header.
4. Receive HTTP 200 with farm/pond operational data under the redaction policy.

Redaction limits financial/owner fields, but it does not prevent the unauthorized inspection itself. This is a Critical authorization and privacy-control failure.

### Lifecycle gaps

- No admin API endpoint exists to revoke a support access grant. The guard respects `revokedAt` when it is set directly in the database, but operators cannot revoke through the product.
- The grant service verifies that a referenced ticket exists, but does not verify that the ticket belongs to the same farm or that the target admin is the ticket assignee. Ticket-farm/assignee linkage must be enforced.

## 5. Support Access Logging and Audit Visibility

| ID | Control | Result | Evidence |
|---|---|---|---|
| `API-25` | Support grant, inspection, and denial events are logged | PASS | Audit actions: `SUPPORT_ACCESS_GRANTED=2`, `FARM_SUPPORT_INSPECT=2`, `FARM_SUPPORT_INSPECT_DENIED=3`; actor/reason/requestId/ipHash complete |
| `PRIV-04` | Approved inspection trace is complete | PASS | Grant=1, inspect=1, denied=2; reason, requestId, and 32-char ipHash present on every event |
| `RBAC-AUDIT-01` | Every permission denial writes an escalation audit | PASS | 73 expected denials produced 73 `PERMISSION_ESCALATION_ATTEMPT` `DENIED` rows |
| `API-24` | Audit history is immutable | PASS | Audit mutation API returns 404; direct SQL UPDATE rejected by append-only trigger |
| `OPS-14` | Audit history filtering, pagination, denial visibility | PASS | CONTENT denied 403; filtered/paginated results correct; escalation visible; pageSize=101 -> 422; no raw sensitive values leaked |
| `RBAC-POLICY-04` | Audit activity feed respects audit permission | **FAIL (High)** | CONTENT_MANAGER receives 50 activity rows including `beforeJson`/`afterJson` |

The audit trail itself is strong: append-only storage, request correlation, hashed IP addresses, reason capture, and denied-escalation logging all passed. The unresolved privacy problem is **who can read it**. The dashboard's recent-activities feed bypasses `admin.audit.read` and exposes audit action data, including before/after JSON, to roles that are forbidden from the audit-log endpoint.

## 6. Account Deletion Workflow

| ID | Control | Result | Evidence |
|---|---|---|---|
| `PRIV-05` | Deletion request transitions user and revokes access | PASS | `DELETE /account` HTTP 202; request `PENDING`; scheduled ~14.00 days; user `DELETION_PENDING`; active sessions 0; old token HTTP 403 `ACCOUNT_INACTIVE`; admin queue masked phone; no raw phone |
| `PRIV-06` | Executing deletion anonymizes core User PII and audits | PASS | Decision HTTP 200; request `EXECUTED` with `executedAt` and reviewer; user `DELETED`; phone `deleted:<id>`; names replaced with deleted-user placeholders; 1 decision audit row; raw phone absent |
| `PRIV-10` | Rejected deletion restores user and login | PASS | Request 202; `REJECTED` decision 200; reviewer set; user `ACTIVE` with original phone; mobile OTP re-login returned the same user ID |
| `PRIV-07` | Residual farm, subscription, and membership data handled | **FAIL (Medium)** | Farm remains and is `ACTIVE`; `ownerUserId` still linked; subscriptions=1; farm members=1; support tickets=0 |
| `PRIV-08` | Deleted account cannot be reactivated via status PATCH | **FAIL (High)** | `PATCH /users/:userId/status` with `ACTIVE` returned HTTP 200; user status changed from `DELETED` to `ACTIVE` |
| `PRIV-09` | Terminal `EXECUTED` decision rejects repetition | **FAIL (Medium)** | Second `EXECUTED` decision returned HTTP 200; 2 decision audit rows written for the same request |

### What passed

The request/execute/reject workflow works for the core `User` record:

- Requesting deletion immediately moves the account to `DELETION_PENDING`, revokes active sessions, blocks the old mobile token, schedules erasure for approximately 14 days, and shows only a masked phone in the admin deletion queue.
- Executing deletion sets the request to `EXECUTED`, records `executedAt` and the reviewing admin, sets the user to `DELETED`, replaces the phone with `deleted:<id>`, replaces display names with deleted-user placeholders, writes an audit row, and leaks no raw phone in the admin user list.
- Rejecting deletion restores `ACTIVE` status and the original phone; mobile OTP login succeeds with the same user ID.

### Residual-data failure (`PRIV-07`)

Executing deletion does not detach or anonymize the user's farm ecosystem. After execution, the test farm remained with status `ACTIVE` and `ownerUserId` still pointing to the deleted user; one subscription and one farm membership remained. The implementation (`eraseUserPiiTx`) updates only the `User` row and does not cascade anonymization, deactivation, ownership transfer, or deletion to financial/billing records.

No documented retention/anonymization policy for this residual data was found or verified. The product must either define and enforce a retention policy for farm/billing records or detach/anonymize them during execution; leaving an ACTIVE farm linked to a deleted user is not an acceptable privacy state.

### Reactivation failure (`PRIV-08`, High)

`updateUserStatus` has no state-transition guard for `DELETED` accounts. An administrator with `admin.users.manage` can PATCH a deleted account back to `ACTIVE` (HTTP 200). The erased phone remains `deleted:<id>`, but the account becomes active again and the deletion state is lost. Terminal `DELETED` status must reject reactivation (HTTP 409/403) unless a separately authorized, audited restoration workflow explicitly exists.

### Repeated execution failure (`PRIV-09`, Medium)

`decideDeletionRequest` reads an existing request but never rejects terminal `EXECUTED` or `REJECTED` requests. A second `EXECUTED` decision returns HTTP 200 and writes a duplicate `USER_DELETION_REQUEST_DECISION` audit row. Terminal decisions must be immutable and return 409/400/403 on repeat.

## 7. Complete Failed Privacy-Related Tests

Direct privacy suite failures:

| ID | Severity | Test | Actual |
|---|---|---|---|
| `PRIV-03` | Medium | Support farm registry omits subscription plan/status | 3/3 farms exposed `subscription { plan, status }` |
| `PRIV-07` | Medium | Deletion handles residual farm/billing records | Farm remains `ACTIVE`, owner link retained, subscription=1, membership=1 |
| `PRIV-08` | High | Deleted account cannot be reactivated | HTTP 200; user status became `ACTIVE` |
| `PRIV-09` | Medium | Repeated `EXECUTED` deletion decision rejected | HTTP 200; 2 decision audit rows |

Cross-suite failures that directly affect privacy:

| ID | Severity | Test | Actual |
|---|---|---|---|
| `API-04` | **Critical** | SUPPORT_AGENT cannot self-grant farm access | HTTP 201 self-grant |
| `API-05` | **Critical** | Self-grant cannot authorize inspection | HTTP 200 farm/pond inspection |
| `RBAC-POLICY-01` | High | CONTENT_MANAGER cannot get financial analytics | HTTP 200; MRR/plan/status mix |
| `RBAC-POLICY-02` | High | SUPPORT_AGENT cannot get financial analytics | HTTP 200; MRR/plan/status mix |
| `RBAC-POLICY-04` | High | Dashboard activities respect `admin.audit.read` | HTTP 200; 50 activities incl. before/after JSON |
| `RBAC-POLICY-03` | Medium | CONTENT_MANAGER cannot get system health | HTTP 200; DB/backup state |
| `RBAC-POLICY-05` | Medium | MFA mandatory for all admin roles | SUPPORT_AGENT and CONTENT_MANAGER report `requiresMfa=false` |

## 8. Commands and Evidence

```powershell
# Isolated in-memory suites (fresh process per suite)
node --import tsx tests/manual/phase12d-run-audit.ts api         # 25 checks: 20 pass, 5 fail (2 Critical, 3 Medium)
node --import tsx tests/manual/phase12d-run-audit.ts rbac        # 161 checks: 156 pass, 5 fail (3 High, 2 Medium)
node --import tsx tests/manual/phase12d-run-audit.ts operations  # 26 checks: 21 pass, 5 fail (1 High, 4 Medium)

# Live verification (read-only/light session activity)
node --import tsx tests/manual/verify-dashboard-live.ts          # 20/20 PASS
node "$env:TEMP\pb_bff_role_check.mjs"                           # 8/14 PASS; 6 role-exposure failures
node "$env:TEMP\pb_cdp_e2e_12c_v2.mjs"                           # ALL PASS (40 checks)
```

The operations/privacy suite contains 16 operations checks and 10 privacy checks. The `PRIV` subset result is 6 passed and 4 failed; the operations failure `OPS-10` is a campaign-targeting defect and is covered in the security audit and final acceptance report.

## 9. Verdict and Required Privacy Actions

**FAIL — do not mark the Admin Console production-ready.**

Required before release:

1. Block SUPPORT_AGENT self-grants, require independent approval, and validate ticket-to-farm and ticket-assignee relationships (`API-04`, `API-05`).
2. Split dashboard permissions/endpoints and conditionally fetch/omit financial analytics, health, and audit activity data in the BFF/UI (`RBAC-POLICY-01`..`04`; live BFF 6 failures).
3. Enforce terminal `DELETED` protection and idempotent deletion decisions (`PRIV-08`, `PRIV-09`).
4. Define and enforce farm/subscription/membership disposal or retention handling on deletion, with documented retention policy (`PRIV-07`).
5. Remove subscription plan/status from the support farm registry response (`PRIV-03`).
6. Require MFA for SUPPORT_AGENT and CONTENT_MANAGER (`RBAC-POLICY-05`).
7. Add a support-grant revocation API and correct the audit/redaction hardening observations before production.

## Account Deletion Retention Policy

When an account deletion request is executed, Pukurbondhu erases direct user
identifiers, terminalizes the account, and applies the following transactional
handling:

- `User.phone` becomes `deleted:<id>`, display names become deleted-user
  placeholders, suspension fields are cleared, and `User.status` becomes
  `DELETED`.
- Active sessions are revoked, and `DELETED` accounts are immutable: status
  PATCH, verification, and session modification endpoints reject them.
- Owned `ACTIVE` farms are archived with a version increment; archived farms
  owned by the deleted user cannot be reactivated.
- Active subscriptions (`TRIALING`, `ACTIVE`, or `PAST_DUE`) on the user's owned
  farms are canceled with `autoRenew = false`, and an append-only
  `SUBSCRIPTION_CANCELED` event is recorded.
- Linked `FarmMember` records found by `userId` or the original phone are
  archived and revoked, with the stored phone replaced by `deleted:<id>` and
  the name replaced by the deleted-member placeholder.
- Historical `OtpChallenge.phone` values for the original phone are replaced by
  `deleted:<id>`.
- Shared farms not owned by the deleted user remain available to other members;
  only the deleted user's membership is anonymized and revoked.

Farm operational records are retained under this policy to preserve shared farm
history, audit integrity, and data consistency for other farm members. Farm
ownership links remain attached only to the anonymized user record. Subscription
records are retained for financial and audit retention; active subscriptions
are canceled rather than hard-deleted, and no raw payment credentials are
stored in the platform. Support tickets and audit records are retained as
support/security history and must not contain raw credentials or authentication
secrets. Legal erasure requests that require deletion of retained farm or
subscription records require a separate, documented administrative procedure
and backup-retention review.
