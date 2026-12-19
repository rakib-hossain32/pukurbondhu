# PukurBondhu Admin Console — Phase 12D Security Audit

> **AB-03 remediation update (2026-12-19):** Authentication findings `AUTH-11`/`AUTH-12`/`AUTH-13`, MFA coverage for `SUPPORT_AGENT`/`CONTENT_MANAGER`, challenge binding/replay, step-up, password change, and secret hygiene were remediated and re-verified. Phase 12D auth is now 15/15 pass and the rate-limit suite is 1/1 pass. This report's historical audit counts remain as recorded; see `AB-03_ADMIN_AUTHENTICATION_SECURITY_REPORT.md`. The Admin Console is still **not production-ready** because Critical/High RBAC, API-security, and privacy failures remain outside AB-03 scope.

> **AB-04 remediation update (2026-12-19):** AB-04 replaced legacy `admin.*` permissions with the granular `platform.*` catalog, enforced deny-by-default backend checks, removed SUPPORT_AGENT self-grant, added independently approved ticket-bound support grants, gated dashboard/financial/audit/health fields, enforced staff privilege ceilings and recent step-up, and closed deleted-user reactivation. Current results: AB-04 suite 8/8, API security 25/25, RBAC 172/172, operations 26/26, integration 9/9, rate-limit 1/1. The historical Phase 12D FAIL counts below remain as the original audit record. AB-04 authorization is ready for AB-05, but the whole Admin Console is still **not production-ready** due to remaining UI placeholders, static support UI, provider configuration, and AB-03 deployment prerequisites. The backend full suite currently passes 77/77. See `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md`.

**Audit date:** 2026-12-18  
**Auditor role:** Principal Application Security Engineer / QA Architect  
**Decision:** **FAIL — NOT PRODUCTION-READY**

## 1. Executive Summary

Phase 12D audited the Admin Console authentication, five-role authorization model, API security controls, privileged-operation safeguards, and supporting audit trails.

All mutating security tests ran against an isolated in-memory PGlite PostgreSQL database created from the real migrations and RBAC seed. Live Neon checks were limited to read-only dashboard/role verification and normal login/session/audit writes; no destructive production operations were performed.

Automated audit suites executed **237 checks**: **219 passed**, **18 failed** (**2 Critical**, **7 High**, **9 Medium**).

Live corroboration results:

- Dashboard-to-Neon cross-check: **20/20 PASS**.
- Headless Admin UI E2E: **40/40 PASS**.
- Live CONTENT_MANAGER BFF/API role check: **8/14 PASS**, with **6 failures** reproducing the dashboard financial/health/audit exposure finding.
- Existing backend regression: `npm test` **15 files / 35 tests PASS**; typecheck, lint, build, and Prisma schema validation PASS.

The Admin Console is **not production-ready** because critical authorization tests failed and high-severity MFA and data-exposure gaps remain unresolved.

## 2. Scope and Method

### 2.1 In scope

- Admin password login, MFA enrollment/verification, session expiry, logout, session revocation, invalid credentials, account lockout, and login rate limiting.
- Server-side RBAC for `SUPER_ADMIN`, `OPERATIONS_ADMIN`, `FINANCE_ADMIN`, `SUPPORT_AGENT`, and `CONTENT_MANAGER`.
- Unauthenticated API access, cross-role access, privilege escalation, cross-farm access, IDOR, mass assignment, invalid payloads, repeated writes, and token reuse after logout.
- Sensitive farm/financial data exposure, PII masking, support-access redaction/logging, audit immutability/redaction, and the account deletion workflow.

### 2.2 Test assets

- `backend/tests/manual/phase12d-audit-helpers.ts`
- `backend/tests/manual/phase12d-audit-fixtures.ts`
- `backend/tests/manual/phase12d-auth-audit.ts`
- `backend/tests/manual/phase12d-api-security-audit.ts`
- `backend/tests/manual/phase12d-rbac-matrix-audit.ts`
- `backend/tests/manual/phase12d-operations-privacy-audit.ts`
- `backend/tests/manual/phase12d-rate-limit-audit.ts`
- `backend/tests/manual/phase12d-integration-audit.ts`
- `backend/tests/manual/phase12d-run-audit.ts`

Each suite ran in a fresh Node process so global in-memory rate-limit state could not leak between suites.

## 3. Authentication Results

| ID | Check | Result | Evidence |
|---|---|---|---|
| `AUTH-01` | SUPER_ADMIN login requires MFA challenge | PASS | HTTP 200; `requiresMfa=true`, challenge token issued, access token omitted |
| `AUTH-02` | MFA challenge token rejected on protected endpoints | PASS | `/auth/me` and `/dashboard/overview` returned HTTP 403 `MFA_VERIFICATION_REQUIRED` |
| `AUTH-03` | Valid TOTP completes MFA and issues access token | PASS | Verify HTTP 200; `/auth/me` HTTP 200 |
| `AUTH-04` | Unknown admin email rejected | PASS | HTTP 401 `ADMIN_BAD_CREDENTIALS`; password not echoed |
| `AUTH-05` | Wrong password rejected | PASS | HTTP 401 `ADMIN_BAD_CREDENTIALS` |
| `AUTH-06` | Suspended admin rejected | PASS | HTTP 403 `ADMIN_ACCOUNT_INACTIVE` |
| `AUTH-07` | Repeated failed passwords lock account | PASS | 5 x 401, then HTTP 403 `ADMIN_LOCKED` |
| `AUTH-08` | Expired session rejected | PASS | HTTP 401 `ADMIN_SESSION_REVOKED` |
| `AUTH-09` | Logout revokes session and blocks reuse | PASS | Logout 200; reused token 401 `ADMIN_SESSION_REVOKED` |
| `AUTH-10` | Cross-admin revocation requires `admin.staff.manage` | PASS | SUPPORT attempt 403; SUPER revoke 200; revoked token 401 |
| `AUTH-11` | MFA enrollment rejects non-challenge access tokens | **FAIL (High)** | Existing `admin_access` token accepted by `/auth/mfa/enroll`; HTTP 200, secret issued |
| `AUTH-12` | MFA verification rejects non-challenge access tokens | **FAIL (High)** | Existing `admin_access` token accepted by `/auth/mfa/verify`; HTTP 200, access token issued |
| `AUTH-13` | MFA enrollment rejects token from revoked session | **FAIL (High)** | After logout, `/auth/mfa/enroll` still returned HTTP 200 |
| `AUTH-14` | Cross-domain, missing, and tampered tokens rejected | PASS | Mobile->admin 401; admin->mobile 401; missing 401; tampered 401 |
| `AUTH-15` | Admin passwords stored as scrypt hashes | PASS | `scrypt$...` hash length 168; plaintext absent |
| `RATE-01` | Login rate limiter rejects attempt 61 in `NODE_ENV=test` | PASS | Attempts 1-60 returned 401; attempt 61 returned 429 `RATE_LIMITED` |

### Authentication findings

1. **MFA challenge type confusion and revoked-session enrollment** (`AUTH-11`, `AUTH-12`, `AUTH-13`). `extractChallengeClaims()` in `backend/src/modules/admin/auth/services/admin-auth.service.ts` verifies signature/audience/issuer but does not require `tokenType === "admin_mfa_challenge"`. `enrollMfa()` also does not load or validate the referenced session, session expiry, revocation, or admin status. A valid access token or a logged-out token can therefore reach MFA enrollment.
2. **MFA policy gap**: `SUPPORT_AGENT` and `CONTENT_MANAGER` are seeded with `requiresMfa: false` in `backend/src/database/seed-rbac.ts`, although both roles can access user/support/content surfaces. This is reported as `RBAC-POLICY-05`.
3. **Rate limiting caveat**: `backend/src/common/middleware/rate-limiter.ts` uses `express-rate-limit`'s default in-memory store. Runtime verification proves the limiter works in-process (test cap 60; production source cap is 15 attempts per 15 minutes), but multi-replica production deployments need a shared store (for example Redis) to enforce a global limit.

## 4. API Security Results

| ID | Check | Result | Evidence |
|---|---|---|---|
| `API-01` | Unauthenticated privileged admin APIs | PASS | 14/14 module endpoints returned 401 |
| `API-02` | Cross-farm farmer isolation | PASS | Farm read/update, pond create, expenses all 403 `CROSS_FARM_FORBIDDEN` |
| `API-03` | Support inspect without grant | PASS | HTTP 403 `SUPPORT_GRANT_REQUIRED` |
| `API-04` | SUPPORT_AGENT cannot self-grant farm access | **FAIL (Critical)** | SUPPORT self-grant returned HTTP 201; caller equals target |
| `API-05` | Self-granted approval cannot bypass independent authorization | **FAIL (Critical)** | SUPPORT inspection after self-grant returned HTTP 200 with farm/pond data |
| `API-06` | Expired support grant rejected | PASS | HTTP 403 `SUPPORT_GRANT_REQUIRED` |
| `API-07` | Independent grant inspection is redacted and logged | PASS | HTTP 200; `FINANCE_AND_OWNER_PII_REDACTED`; no financial/owner fields |
| `API-08` | Support inspection requires reason header | PASS | Missing/short reason -> HTTP 403 `SUPPORT_REASON_REQUIRED` |
| `API-09` | Unknown/malformed campaign identifier | PASS | Unknown UUID 404; malformed UUID 422 `VALIDATION_ERROR` |
| `API-10` | Unknown/malformed user identifier | PASS | Unknown UUID 404; malformed UUID 422 |
| `API-11` | Unknown/malformed ticket identifier | PASS | Unknown UUID 404; malformed UUID 422 |
| `API-12` | Unknown/malformed subscription farm identifier | PASS | Unknown UUID 404; malformed UUID 422 |
| `API-13` | User status mass assignment ignored | PASS | Status changed; phone/display name stayed unchanged |
| `API-14` | Subscription mass assignment ignored | PASS | `id`/`farmId` unchanged; `updatedByAdminId` is caller |
| `API-15` | Support ticket mass assignment ignored | PASS | Server-generated `TCK-` number; status `OPEN` |
| `API-16` | Staff creation mass assignment ignored | PASS | Account `ACTIVE`, attempts 0, MFA record absent |
| `API-17` | Malformed JSON returns client error | **FAIL (Medium)** | Returned HTTP 500 `INTERNAL_ERROR` instead of 400 `INVALID_JSON` |
| `API-18` | Oversized JSON returns payload-too-large | **FAIL (Medium)** | >1 MB body returned HTTP 500 instead of 413 `PAYLOAD_TOO_LARGE` |
| `API-19` | Invalid enum / negative numbers | PASS | HTTP 422 `VALIDATION_ERROR` with field errors |
| `API-20` | SQL-like search input treated as data | PASS | HTTP 200 with zero matches, no 500 |
| `API-21` | Repeated campaign dispatch is idempotent/rejected | **FAIL (Medium)** | First dispatch created 1 notification; second returned 200 and created a duplicate (2 total) |
| `API-22` | Notification read-state transition | PASS | Mobile list contained notification; mark-read 200 and persisted `readAt` |
| `API-23` | Sensitive audit before/after redaction | PASS | password/token/authorization/secret `[REDACTED]`; phones masked; IP hash length 32 |
| `API-24` | Audit history immutable via API/SQL | PASS | PATCH `/audit-logs` 404; direct SQL UPDATE rejected by append-only trigger |
| `API-25` | Support grant/inspect/denial audit rows | PASS | Counts: grants 2, inspections 2, denials 3; actor/reason/requestId/ipHash complete |

### API security findings

1. **Critical self-authorization bypass (`API-04`, `API-05`)**. `POST /api/v1/admin/farms/:farmId/support-access-grants` in `backend/src/modules/admin/farms/farms.routes.ts` is guarded only by `admin.support.manage`, which `SUPPORT_AGENT` holds. `CreateSupportGrantSchema` accepts a caller-selected `targetAdminId`, and `admin-support-access.guard.ts` accepts any active grant for the SUPPORT_AGENT. A SUPPORT_AGENT can therefore grant itself farm access and immediately inspect the farm. The grant flow must require an independent privileged approver, reject self-grants, and verify ticket/farm/assignee relationships.
2. **Parser errors become 500s (`API-17`, `API-18`)**. `backend/src/common/middleware/error-handler.ts` does not translate Express JSON parser errors (`SyntaxError` / `entity.parse.failed` and `entity.too.large`) into 400/413 responses.
3. **Repeated campaign dispatch and ignored targeting (`API-21`, `OPS-10`)**. `dispatchCampaign()` has no state/idempotency guard, so repeated requests duplicate in-app notifications; `findActiveUserIds()` ignores `targetRole`, `targetDistrict`, and `targetPlan` filters and caps recipients at 500.
4. **Passing controls**: unauthenticated requests are rejected server-side, cross-farm isolation is enforced, unknown/malformed IDs are handled safely, mass-assignment fields are ignored, invalid payloads return 422, audit immutability and key-based redaction work, and independently granted support inspection is correctly redacted and reason-gated.

## 5. Findings and Required Remediation

### SEC-01 — Critical: SUPPORT_AGENT self-grants farm access

- **Tests:** `API-04` (HTTP 201 self-grant), `API-05` (HTTP 200 inspection after self-grant).
- **Source:** `backend/src/modules/admin/farms/farms.routes.ts`, `backend/src/common/guards/admin-support-access.guard.ts`, `backend/src/modules/admin/farms/services/farms.service.ts`.
- **Impact:** A support account can bypass the intended independently approved, time-limited farm-inspection control and read farmer farm/pond operational data.
- **Required remediation:** Introduce a dedicated grant permission limited to SUPER_ADMIN/OPERATIONS_ADMIN (not `SUPPORT_AGENT`), reject `targetAdminId === actor.id`, require an approved ticket linked to the same farm, record independent approval metadata, and add a server-side revoke endpoint.

### SEC-02 — High: MFA challenge token type and revoked-session validation gaps

- **Tests:** `AUTH-11`, `AUTH-12`, `AUTH-13`.
- **Source:** `backend/src/modules/admin/auth/services/admin-auth.service.ts` (`extractChallengeClaims`, `enrollMfa`, `verifyMfa`).
- **Impact:** Access tokens and revoked-session tokens can call MFA enroll/verify endpoints; enrollment can mutate MFA state after logout.
- **Required remediation:** Require `tokenType === "admin_mfa_challenge"` in `extractChallengeClaims`; in both enroll and verify load the session, enforce owner/admin match, active account, expiry, non-revocation, and token-hash binding; consider one-time challenge nonces.

### SEC-03 — High: Dashboard routes leak finance, health, and audit data to roles without those permissions

- **Tests:** `RBAC-POLICY-01`, `RBAC-POLICY-02`, `RBAC-POLICY-03`, `RBAC-POLICY-04`, plus live BFF check (6 failures).
- **Evidence:** CONTENT_MANAGER and SUPPORT_AGENT both received HTTP 200 from `/dashboard/subscription-analytics` (live: `activeMrrBdt=747`, plan mix exposed). CONTENT_MANAGER received `/dashboard/system-health` (200) and `/dashboard/recent-activities` (200, 50 activities in PGlite; live BFF 8 activities). The BFF `admin/src/lib/server/dashboard-service.ts` calls all six dashboard endpoints for every role and only gates `recentFarms`; the view model always includes `subscription`, `health`, and `activities`.
- **Source:** `backend/src/modules/admin/dashboard/dashboard.routes.ts` uses only `admin.dashboard.read` for all six endpoints.
- **Required remediation:** Split dashboard permissions/endpoints (`admin.subscriptions.read`/finance analytics, `admin.monitoring.read` for health, `admin.audit.read` for activities), enforce them server-side per route, and conditionally fetch/omit restricted sections in the BFF/UI.

### SEC-04 — Medium: Malformed and oversized JSON return HTTP 500

- **Tests:** `API-17`, `API-18`.
- **Source:** `backend/src/common/middleware/error-handler.ts`.
- **Required remediation:** Map `entity.parse.failed` to 400 `INVALID_JSON` and HTTP 413 parser failures to 413 `PAYLOAD_TOO_LARGE`; keep generic errors as 500 only for unexpected exceptions.

### SEC-05 — Medium: Campaign dispatch is not idempotent and ignores audience filters

- **Tests:** `API-21`, `OPS-10`.
- **Evidence:** Second dispatch returned 200 and increased notifications from 1 to 2. A campaign targeting a non-existent role/district/plan still created 5 notifications for all 5 active users.
- **Source:** `backend/src/modules/admin/content/services/content.service.ts`, `backend/src/modules/admin/content/repositories/content.repository.ts`.
- **Required remediation:** Allow dispatch only from `DRAFT`, enforce unique `(campaignId, userId)` or an idempotency key, return 409 on repeat, implement role/district/plan filtering in the recipient query, and batch beyond 500 recipients.

### SEC-06 — Medium: MFA not mandatory for all administrative roles

- **Test:** `RBAC-POLICY-05`.
- **Evidence:** Role catalog reports `SUPPORT_AGENT.requiresMfa=false` and `CONTENT_MANAGER.requiresMfa=false`; only SUPER/OPERATIONS/FINANCE require MFA.
- **Source:** `backend/src/database/seed-rbac.ts`.
- **Required remediation:** Require MFA for every administrative role, especially roles with access to user/support PII or content publishing.

### SEC-07 — Medium/High: Public support grant lifecycle gaps

- No API route exists to revoke a `SupportAccessGrant`; the guard respects `revokedAt` when set directly (`PRIV-04` revoked grant -> 403), but operators cannot revoke through the product.
- The grant service checks that `ticketId` exists but does not verify the ticket belongs to the same farm or target admin.

### SEC-08 — Medium/Low: Other hardening observations

- `GET /api/v1/admin/farms` returns `subscription: { plan, status }` to SUPPORT_AGENT (`PRIV-03`), despite `admin.farms.read` being described as non-financial metadata.
- Audit redaction is key-name based (`redactSensitiveObject`); secrets embedded in arbitrary string values or unrecognized keys are not scrubbed. Audit rows expose `beforeJson`/`afterJson` through the dashboard activities feed to roles without `admin.audit.read` (`RBAC-POLICY-04`).
- Failed login audit rows store the attempted normalized email in `targetId` (privacy observation; consider hashing or suppressing).
- Admin session cookies contain the bearer access token/session metadata as base64 JSON in an HTTP-only, SameSite=Lax cookie. Production requires TLS and `Secure` cookies; local verification used `ADMIN_COOKIE_SECURE=false` and a production override could disable `Secure` insecurely.

## 6. Validation Commands and Results

```powershell
# Backend baseline (run from backend/)
npm run typecheck   # PASS
npm run lint        # PASS
npm run prisma:validate  # PASS (schema valid)
npm run build       # PASS
npm test            # PASS: 15 files, 35 tests

# Phase 12D audit suites (each in a separate process)
node --import tsx tests/manual/phase12d-run-audit.ts auth        # 15 checks: 12 pass, 3 fail (High)
node --import tsx tests/manual/phase12d-run-audit.ts api         # 25 checks: 20 pass, 5 fail (Critical 2, Medium 3)
node --import tsx tests/manual/phase12d-run-audit.ts rbac        # 161 checks: 156 pass, 5 policy fail (High 3, Medium 2)
node --import tsx tests/manual/phase12d-run-audit.ts operations  # 26 checks: 21 pass, 5 fail (High 1, Medium 4)
node --import tsx tests/manual/phase12d-rate-limit-audit.ts      # 1 check: 1 pass
node --import tsx tests/manual/phase12d-integration-audit.ts     # 9 checks: 9 pass
```

Live checks (read-only/light session activity):

```powershell
node --import tsx tests/manual/verify-dashboard-live.ts   # 20/20 PASS against Neon
node "$env:TEMP\pb_cdp_e2e_12c_v2.mjs"                    # E2E: ALL PASS (40 checks)
node "$env:TEMP\pb_bff_role_check.mjs"                    # 8/14 PASS; 6 role-exposure failures
```

## 7. Verdict

**FAIL — do not mark the Admin Console production-ready.**

Critical test `API-04`/`API-05` (SUPPORT_AGENT self-grant and inspection) and high-severity `AUTH-11`/`AUTH-12`/`AUTH-13` (MFA challenge/session validation) must be fixed before release. The high-severity dashboard data exposure (`RBAC-POLICY-01`, `RBAC-POLICY-02`, `RBAC-POLICY-04`) and deletion-state/privacy gaps must also be closed and the full Phase 12D suite rerun with all critical/high tests passing.
