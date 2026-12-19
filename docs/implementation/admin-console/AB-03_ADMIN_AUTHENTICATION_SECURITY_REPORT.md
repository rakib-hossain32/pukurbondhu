# PukurBondhu Admin Console — AB-03 Production-Grade Admin Authentication & Session Security

**Phase:** AB-03
**Date:** 2026-12-19
**Role:** Senior Application Security Architect
**Scope:** Admin authentication, MFA challenge binding, session lifecycle, password change, step-up verification, rate limiting, secret hygiene, and Admin BFF session hardening
**Boundary:** AB-03 stops here. No AB-04 work was started.

## 1. Executive Outcome

AB-03 remediated the authentication and session-security defects identified by the AB-01 Authentication and Security Audit and Phase 12D `AUTH-11`..`AUTH-13`.

Delivered controls:

- MFA challenge endpoints accept only `admin_mfa_challenge` bearer tokens. Access tokens, mobile tokens, forged tokens, and wrong-account tokens are rejected.
- Login creates a five-minute challenge session and stores the SHA-256 hash of the exact challenge token. Enrollment and verification require matching admin, session, token hash, active account, non-revoked session, unexpired session, and unverified MFA state.
- MFA verification rotates the stored token hash in a conditional transaction, making the challenge single-use and preventing replay.
- Recovery codes are 80-bit single-use codes stored only as SHA-256 hashes; consumption is atomic inside the MFA verification transaction.
- MFA is mandatory for every administrative role (`SUPER_ADMIN`, `OPERATIONS_ADMIN`, `SUPPORT_AGENT`, `CONTENT_MANAGER`, `FINANCE_ADMIN`) at login, in the admin auth guard, in the RBAC seed, and in migration `0003`.
- Authenticated password change verifies the current password, rejects reuse, updates the scrypt hash, revokes all sessions for that administrator in one transaction, and audits success/failure.
- Recent MFA step-up (10-minute window) is enforced on high-risk operations: staff create/role/status, configuration feature flags/settings, backup trigger, support-access grant creation, user status/deletion decisions, subscription updates, and password change.
- MFA challenge and step-up failures are session-throttled: five invalid attempts return HTTP 429 `MFA_ATTEMPTS_EXCEEDED` and revoke the session.
- Login lockout remains five failed passwords for 15 minutes with correct reset-after-expiry behavior.
- JWT verification pins `HS256`, issuer `pukurbondhu-api`, and the domain-specific audience. Production configuration requires distinct 32+ character JWT/MFA secrets and a 16+ character audit IP salt.
- Rate limiting uses a trusted-proxy-aware IP configuration (`TRUST_PROXY_HOPS`), and server request/header timeouts are configured.
- The Admin BFF clears stale cookies on upstream 401, forces `Secure` cookies in production, redirects unauthenticated/expired console sessions to `/login`, and hardens the post-login redirect sanitizer.
- `backend/.env` was removed from the Git index and is ignored by `backend/.gitignore`; it is not present in commit history. No secret values were printed or committed.

**Authentication verdict:** The in-scope AB-03 controls are implemented and verified by negative security tests. **The Admin Console is still not production-ready** because deployment prerequisites remain and out-of-scope Phase 12D Critical/High findings (`API-04`/`API-05`, `RBAC-POLICY-01`/`02`/`04`, `PRIV-08`) remain unresolved. See Sections 8–10.

## 2. Threat Analysis

| Threat | Attack path | Pre-AB-03 exposure | AB-03 control | Residual risk |
|---|---|---|---|---|
| MFA token-type confusion | Use an `admin_access` token or mobile token on `/mfa/enroll` or `/mfa/verify` | High: access tokens accepted by MFA endpoints (`AUTH-11`, `AUTH-12`) | Challenge extractor requires `tokenType === "admin_mfa_challenge"`; access/mobile tokens rejected with 401 | None identified in tested paths |
| Challenge substitution / session confusion | Forge or re-sign a challenge JWT pointing at another session or admin | High: JWT claims were not matched to the session row or stored token hash | Session lookup validates admin binding, exact token-hash binding, token type, and active MFA state | Requires JWT secret compromise to attempt; hash binding still prevents replay without the original bound token |
| Challenge replay | Reuse the same challenge token after successful verification | High: no single-use challenge state | Transaction conditionally rotates the session token hash to the issued access token; replay returns 401 | None identified in tested paths |
| Revoked/expired session MFA bypass | Logout or expire a session, then use its challenge token to enroll or verify MFA | High: revoked sessions could still enroll (`AUTH-13`) | Every challenge use reloads the session and rejects revoked, expired, inactive, or wrong-admin sessions during both enrollment and verification | None identified in tested paths |
| MFA policy gaps by role | Compromise a `SUPPORT_AGENT` or `CONTENT_MANAGER` account that did not require MFA | High: two roles had `requiresMfa = false` | Seed and migration set all five roles to require MFA; login always issues an MFA challenge; guard fails closed if MFA is missing | None identified in tested paths |
| Password brute force / credential stuffing | Repeated login attempts against one account or many accounts | Partially mitigated: in-memory IP limiter and account lockout existed | Account lockout (5 failures / 15 minutes), lock-expiry reset, IP auth limiter, and generic unknown-email handling remain; IP hashing added to unknown-email audit target | In-memory store is not shared across replicas; no distributed account-level rate limiter |
| MFA brute force | Repeated TOTP/recovery guesses on one challenge session or step-up session | Medium: no per-session failure cap for MFA | Five invalid attempts on verify or step-up revoke the session and return 429; success resets the failure counter; auth endpoint rate limiter also applies | A new login session can retry subject to password knowledge and IP rate limit |
| Stolen-session privileged action | Use a valid access token for a high-risk operation without fresh MFA | High: no step-up assertion | `requireRecentAdminStepUp` requires `stepUpVerifiedAt` within 10 minutes on high-risk routes; login MFA completion establishes the initial freshness window | Bearer token theft remains usable for non-step-up read operations until expiry/revocation |
| Password-change persistence / reuse | Change a compromised password while old sessions remain active, or reuse the old password | High: no change-password workflow | Current-password verification, 12+ character new password, reuse rejection, transactional session revocation, step-up requirement, audit | Password reset after forgetting credentials remains blocked by missing delivery infrastructure |
| JWT algorithm/issuer/audience confusion | Forge an HS384 token, wrong audience, wrong issuer, or cross-domain token | Medium: verification relied on library defaults for some checks before AB-03 | `jwtVerify` pins `algorithms: ["HS256"]`, issuer, and audience; tests cover HS384, wrong audience, wrong issuer, mobile tokens, and tampered tokens | Current design uses one HS256 secret per domain without `kid`/key-ring rotation; secret rotation requires session invalidation |
| Secret exposure in repository | Commit `.env`, JWT secrets, MFA key, or audit salt | Critical: `backend/.env` was staged/tracked in the index | Removed from index; `.env`/`.env.*` ignored except `.env.example`; production validation rejects short/missing/duplicate secrets; no values printed | Working-tree and CI copies must be treated as exposed; rotate credentials operationally if there is any exposure concern |
| TOTP secret / recovery-code leakage | Read TOTP secrets from the database or recover codes from logs/audit | Medium: storage was encrypted but audit/test coverage was incomplete | TOTP secrets are AES-256-GCM encrypted with random IV/tag; recovery codes are high-entropy SHA-256 hashes; tests verify encrypted storage, hashed codes, and absence of secrets in audit logs | `MFA_ENCRYPTION_KEY` has no version/key-ring; changing it invalidates existing enrollments |
| Logout/session reuse and stale BFF cookie | Reuse an old token after logout, or keep using a stale browser cookie after upstream 401 | Medium: backend revocation passed for normal APIs but MFA enrollment bypassed it; `/dashboard` did not clear cookie on 401 | Logout revokes the session; guards reject revoked/expired/hash-mismatched sessions; BFF clears cookie on 401 and console layout redirects to `/login` | Cookie stores the raw backend bearer token as HttpOnly/SameSite=Lax JSON; an opaque/sealed server session is a future hardening improvement |
| CSRF on Admin BFF mutations | Cross-site form/fetch attempts to hit BFF auth routes with a browser cookie | Low-to-Medium: `SameSite=Lax` exists, no explicit Origin/Sec-Fetch-Site validation | Cookie remains `HttpOnly`, `SameSite=Lax`, `Secure` in production, and auth BFF handlers select only required fields | Explicit Origin/CSRF validation is not implemented in this phase; add at edge or BFF follow-up |

## 3. Authentication Flow Diagrams

### 3.1 Password Login and MFA Challenge

```text
Client
  |
  | POST /api/v1/admin/auth/login {email, password}
  v
Rate limiter (auth + general)
  |
  v
AdminAuthService.login
  |- normalize email; lookup AdminAccount + role + MFA
  |- unknown email -> audit ADMIN_LOGIN_FAILED (hashed targetId), 401
  |- inactive -> 403 ADMIN_ACCOUNT_INACTIVE
  |- active lockout -> 403 ADMIN_LOCKED
  |- scrypt verify password
  |    |- failure -> increment failedLoginAttempts (5 -> lock 15m), audit, 401
  |    '- success -> reset failedLoginAttempts/lockedUntil
  |- create AdminSession (mfaVerified=false, TTL 5m, placeholder tokenHash)
  |- sign admin_mfa_challenge JWT (HS256, iss, aud, sub, sessionId, roleCode, mfaVerified=false, 5m)
  |- conditionally bind SHA-256(exact challenge JWT) to AdminSession.tokenHash
  '- audit ADMIN_PASSWORD_VERIFIED_MFA_PENDING, return challengeToken (no accessToken)
```

### 3.2 MFA Enrollment and Verification

```text
POST /mfa/enroll or /mfa/verify (Bearer challengeToken)
  |
  v
requireValidChallenge
  |- require Bearer; jwtVerify(admin secret, HS256, issuer, audience)
  |- require tokenType == admin_mfa_challenge
  |- load AdminSession + AdminAccount + role + AdminMFA
  |- require session.adminId == claims.sub
  |- require admin ACTIVE, session.revokedAt == null, session.expiresAt > now
  |- require claims.mfaVerified == false and session.mfaVerified == false
  '- require session.tokenHash == SHA-256(presented challenge token)

/mfa/enroll
  |- reject if MFA already enabled
  |- generate TOTP secret + 8 recovery codes
  |- AES-256-GCM encrypt TOTP secret
  |- store SHA-256(normalized recovery codes) and encrypted secret
  '- audit ADMIN_MFA_ENROLL_STARTED

/mfa/verify {code}
  |- verify TOTP (SHA1, 6 digits, 30s, window 1) OR hashed recovery code
  |- invalid code -> increment session.mfaFailedAttempts; 5th revokes session + 429
  |- valid code -> transaction:
  |    |- if recovery code: atomically remove hash (single use)
  |    |- enable MFA + set verifiedAt
  |    |- conditional UPDATE AdminSession WHERE tokenHash == old challenge hash
  |    |- rotate tokenHash to SHA-256(accessToken), mfaVerified=true,
  |    |  mfaVerifiedAt=now, stepUpVerifiedAt=now, mfaFailedAttempts=0, expiry=+8h
  |    '- touch AdminAccount.lastLoginAt
  '- audit ADMIN_MFA_VERIFIED, return accessToken (admin_access, 8h)
```

### 3.3 Protected Request and Step-Up

```text
Protected /api/v1/admin/* request
  |
  v
requireAdminAuth
  |- Bearer JWT verify: HS256, issuer, audience, required claims
  |- reject non-admin_access tokenType
  |- load session; require:
  |    adminId == sub, tokenHash == SHA-256(token), revokedAt == null,
  |    expiresAt > now, admin.status == ACTIVE
  |- require MFA enabled for the account AND session.mfaVerified AND claims.mfaVerified
  '- build req.adminUser from DB role/permissions (+ mfaVerifiedAt, stepUpVerifiedAt)
  |
  v
requireAdminPermission(...)
  |
  v
requireRecentAdminStepUp(600s) [high-risk routes only]
  |- require stepUpVerifiedAt != null and age <= 10 minutes
  |- else audit ADMIN_STEP_UP_REQUIRED and return 403 STEP_UP_REQUIRED
  |
  v
Handler

POST /auth/step-up {code}
  |- requireAdminAuth + auth rate limiter + validation
  |- verify TOTP or single-use recovery code against session's AdminMFA
  |- invalid -> increment failure count; 5th revokes session + 429
  '- valid -> consume recovery code if used, set stepUpVerifiedAt=now,
     reset failure count, audit ADMIN_STEP_UP_VERIFIED
```

### 3.4 Password Change and Session Revocation

```text
POST /auth/password/change
  |- requireAdminAuth
  |- requireRecentAdminStepUp(600s)
  |- auth rate limiter + ChangePasswordSchema (current 8-200, new 12-200, not equal)
  |- verify current password with scrypt timing-safe compare
  |- reject reuse with 409 PASSWORD_REUSE (service defense-in-depth)
  |- transaction:
  |    |- update AdminAccount.passwordHash (new random salt scrypt)
  |    '- revoke all non-revoked AdminSession rows for admin (reason + timestamp)
  '- audit ADMIN_PASSWORD_CHANGED; all prior access tokens now fail guard (401)
```

## 4. Requirement-to-Implementation Mapping

| AB-03 requirement | Implementation |
|---|---|
| 1. Correct MFA challenge token validation | `extractChallengeClaims`, `requireValidChallenge`, `verifyAdminToken` algorithm/claim checks |
| 2. Bind challenges to authenticated session | `bindChallengeSessionToken`; `requireValidChallenge` hash/admin/session checks; `activateMfaSessionTx` conditional update |
| 3. Single-use challenge semantics | Token hash rotation in `activateMfaSessionTx`; replay returns `MFA_CHALLENGE_REPLAYED`/401; recovery consumption atomic |
| 4. Active/unrevoked/unexpired validation during MFA | `requireValidChallenge` checks active admin, `revokedAt`, `expiresAt`, session `mfaVerified`, and token hash |
| 5. Prevent revoked/invalid MFA enrollment/verification | Same challenge validation runs for both enrollment and verification; tests cover both |
| 6. Universal MFA enforcement | Login unconditionally issues challenge; `requireAdminAuth` fails closed; seed + migration set all roles `requiresMfa=true` |
| 7. Password recovery/reset/change | Authenticated `POST /auth/password/change` implemented with step-up, reuse check, session revocation, audit. Forgot/reset intentionally not faked: no email/SMTP provider in dependencies/configuration |
| 8. Recent step-up for sensitive operations | `admin-step-up.guard.ts` wired to staff, configuration, backup, support grants, user status/deletion, subscription update, password change |
| 9. Consistent session revocation/expiry/logout | Guard checks session hash/revocation/expiry; logout, revoke-one, revoke-all, password change, staff role/status, and failed MFA/step-up all revoke consistently; BFF clears 401 cookies |
| 10. Recovery codes/TOTP secret/encryption review | AES-256-GCM secret encryption; 80-bit recovery codes stored as SHA-256 hashes; normalized single-use consumption; audit/log redaction verified by tests |
| 11. Lockout, rate limiting, brute force | Password lockout (5/15m), auth and general IP rate limiters, per-session MFA/step-up failure cap (5), `TRUST_PROXY_HOPS`, request/header timeouts |
| 12. JWT issuer/audience/algorithm/secrets | `jwtVerify` pins `HS256`, issuer, audience; production env requires distinct >=32-char JWT/MFA secrets and >=16-char audit salt; `.env` untracked/ignored; rotation procedure documented below |

## 5. Changed Files

### Backend source and schema

- `backend/prisma/schema.prisma` — `AdminSession.mfaVerifiedAt`, `stepUpVerifiedAt`, `mfaFailedAttempts`
- `backend/prisma/migrations/0003_ab03_admin_auth_hardening/migration.sql` — new migration
- `backend/src/database/seed-rbac.ts` — all admin roles require MFA
- `backend/src/common/security/crypto.ts` — pinned JWT algorithms; recovery-code generation/normalization
- `backend/src/common/errors/app-error.ts` — `TooManyRequestsError` (429)
- `backend/src/types/express.d.ts` — admin session MFA/step-up timestamps
- `backend/src/config/env.ts` — `TRUST_PROXY_HOPS`, production audit-salt and distinct-key checks
- `backend/src/app.ts` — conditional trust proxy configuration
- `backend/src/server.ts` — headers/request timeouts
- `backend/.gitignore`, `backend/.env.example` — env ignore rules and documented proxy hop placeholder
- `backend/src/modules/admin/auth/repositories/admin-auth.repository.ts` — challenge binding, atomic activation, recovery consumption, failure counters, revoke-all
- `backend/src/modules/admin/auth/services/admin-auth.service.ts` — hardened login/MFA/step-up/password workflows
- `backend/src/modules/admin/auth/validations/admin-auth.validation.ts` — login/MFA/step-up/password schemas
- `backend/src/modules/admin/auth/dto/admin-auth.dto.ts`, `mappers/admin-auth.mapper.ts` — step-up timestamp in session summary
- `backend/src/modules/admin/auth/controllers/admin-auth.controller.ts`, `admin-auth.routes.ts` — `/auth/step-up`, `/auth/password/change`, `DELETE /auth/sessions`
- `backend/src/modules/admin/auth/guards/admin-auth.guard.ts` — fail-closed universal MFA and session timestamp propagation
- `backend/src/modules/admin/auth/guards/admin-step-up.guard.ts` — new recent step-up guard
- `backend/src/modules/admin/staff/staff.routes.ts`, `configuration/configuration.routes.ts`, `backup/backup.routes.ts`, `farms/farms.routes.ts`, `users/users.routes.ts`, `subscriptions/subscriptions.routes.ts` — step-up wiring
- `backend/.env` — removed from Git index (local file preserved; never committed in history)
- Generated/compiled outputs refreshed by Prisma generation/build (not hand-edited)

### Admin BFF/frontend

- `admin/src/server/dashboard.ts` — clear session cookie on upstream 401
- `admin/src/lib/server/session.ts` — production ignores `ADMIN_COOKIE_SECURE=false` and always uses `Secure`
- `admin/src/components/layout/app-shell-wrapper.tsx` — server-side redirect to `/login` for missing/expired/unauthorized sessions
- `admin/src/app/login/page.tsx` — hardened relative redirect sanitizer; `mfaEnrolled` awareness in enrollment UI

### Tests and audit harnesses

- `backend/tests/08-ab03-admin-auth-security.test.ts` (new) — token types, binding, replay, revoked/expired sessions, role MFA coverage, step-up/password/JWT claims
- `backend/tests/09-ab03-admin-auth-negative.test.ts` (new) — lockout/expiry, MFA/step-up failure caps, password change negatives, issuer check, encrypted storage/audit redaction
- `backend/tests/01-database-and-immutability.test.ts` — migration inventory updated for `0003`
- `backend/tests/08-ab02-platform-architecture.test.ts` — production env validation coverage for audit salt and key distinctness
- `backend/tests/manual/phase12d-audit-helpers.ts` — MFA-aware test login helper
- `backend/tests/manual/phase12d-auth-audit.ts` — MFA-aware session lifecycle tests; unconditional `AUTH-12`
- `backend/tests/manual/phase12d-operations-privacy-audit.ts` — MFA-aware staff lifecycle logins
- `backend/tests/manual/verify-role-restrictions.ts` — Updated content-role expectation for universal MFA (live script; not run against production data)

### Documentation

- `docs/implementation/admin-console/AB-03_ADMIN_AUTHENTICATION_SECURITY_REPORT.md` (this report)
- Aligned status banners/migration notes in existing Admin security, backend, frontend-audit, and migration docs

## 6. Security Test Matrix

| ID | Requirement | Scenario | Expected | Result |
|---|---|---|---|---|
| `AB03-TOK-01` | Token-type validation | `admin_access`, mobile, and forged-secret tokens on `/mfa/enroll` and `/mfa/verify` | 401/403; no secret or access token issued | **PASS** |
| `AB03-BIND-01` | Session/admin binding | Token for another admin on session A; re-signed token with session B's ID but wrong bound hash | 401 on both | **PASS** |
| `AB03-REPLAY-01` | Single-use semantics | Reuse challenge after verify; reuse recovery code on a new challenge | 401 on both | **PASS** |
| `AB03-SESSION-01` | Session lifecycle during MFA | Revoked and expired sessions used for enrollment **and** verification | 401 on all four cases | **PASS** |
| `AB03-MFA-ROLE-01` | Universal MFA | All five roles have `requiresMfa=true`; each login returns challenge and no access token | 5/5 roles challenge-only | **PASS** |
| `AB03-STEPUP-01` | Fresh step-up | Stale step-up blocks backup trigger (403 `STEP_UP_REQUIRED`); invalid step-up 401; valid step-up 200; password change revokes old token | Matches expected | **PASS** |
| `AB03-JWT-01` | JWT claims | HS384, wrong audience, wrong issuer rejected | 401 on all | **PASS** |
| `AB03-LOCKOUT-01` | Password lockout | 5 failures → lock; correct password during lock → 403 `ADMIN_LOCKED`; after expiry wrong attempt resets count; success clears lock | Matches expected | **PASS** |
| `AB03-MFA-LOCKOUT-01` | MFA brute force | 4 invalid codes → 401; 5th → 429 `MFA_ATTEMPTS_EXCEEDED`; session revoked | Matches expected | **PASS** |
| `AB03-STEPUP-LOCKOUT-01` | Step-up brute force | 4 invalid step-up codes → 401; 5th → 429; session revoked | Matches expected | **PASS** |
| `AB03-PASSWORD-01` | Password change | Stale step-up 403; wrong current password 401; reuse 422; valid change 200; all tokens revoked; old password 401; new password challenge 200 | Matches expected | **PASS** |
| `AB03-STORAGE-01` | Secret storage/audit | TOTP secret encrypted (3-part GCM payload, not plaintext); 8 recovery hashes; raw recovery codes absent; audit rows contain no password/secret/tokens/codes | Matches expected | **PASS** |
| `RATE-01` | Login rate limiting | 60 test-limit login attempts 401; 61st returns 429 `RATE_LIMITED` | Matches expected | **PASS** |
| `PHASE12D-AUTH` | Regression | Phase 12D auth audit including `AUTH-11`/`AUTH-12`/`AUTH-13` | 15/15 | **PASS** |
| `PHASE12D-INTEGRATION` | Service integration | Fixture/data-flow checks including dashboard/auth integration | 9/9 | **PASS** |

## 7. Actual Test Results

Run date: 2026-12-19. Commands were executed against isolated in-memory PGlite databases built from the real migrations and RBAC seed; no production data was modified.

```text
backend/
  npm run typecheck                              PASS
  npm run lint                                   PASS
  npm run prisma:validate                        PASS
  npm run build                                  PASS
  npm test                                       PASS — 18 files, 54 tests
  node --import tsx tests/manual/phase12d-run-audit.ts auth
                                                 PASS — 15 total, 15 passed, 0 failed
  node --import tsx tests/manual/phase12d-rate-limit-audit.ts
                                                 PASS — 1 total, 1 passed, 0 failed
  node --import tsx tests/manual/phase12d-integration-audit.ts
                                                 PASS — 9 total, 9 passed, 0 failed

admin/
  npx tsc --noEmit                               PASS
  npm run lint                                   PASS
  npm run build                                  PASS — Next.js 16.5.3 build completed
```

Additional AB-03 unit/integration suites: `tests/08-ab03-admin-auth-security.test.ts` + `tests/09-ab03-admin-auth-negative.test.ts` = **11/11 PASS**.

Secret hygiene checks:

```text
git ls-files -- backend/.env                     -> empty
git rev-list --all -- backend/.env               -> empty (not in commit history)
git check-ignore -v -- backend/.env              -> backend/.gitignore:35:.env
```

### Out-of-scope Phase 12D suites (recorded for release transparency)

These suites were rerun after AB-03 to ensure no auth regression; they are not AB-03 deliverables and remain release blockers:

```text
phase12d api suite       22/25 pass — API-04/API-05 Critical; API-21 Medium
phase12d rbac suite      157/161 pass — RBAC-POLICY-01/02/04 High; RBAC-POLICY-03 Medium
phase12d operations suite 21/26 pass — PRIV-08 High; OPS-10, PRIV-03, PRIV-07, PRIV-09 Medium
```

The Admin Console must not be marked production-ready while these Critical/High findings remain.

## 8. Migration and Deployment Requirements

1. **Back up and apply migration** `backend/prisma/migrations/0003_ab03_admin_auth_hardening/migration.sql` using the approved deployment process (`npm run prisma:migrate:deploy`), then verify with `npm run prisma:validate` and a post-deploy schema check. The migration adds `mfaVerifiedAt`, `stepUpVerifiedAt`, and `mfaFailedAttempts` to `admin_sessions`, adds the non-negative attempt constraint, and sets `admin_roles.requiresMfa = true` for all roles.
2. **Session cutover:** Existing admin sessions have null `stepUpVerifiedAt` and will be required to step up before sensitive operations. For a clean security cutover, revoke all admin sessions during deployment (using the authenticated revoke-all endpoint or an approved database-runbook update) and require re-authentication plus MFA.
3. **First login after deployment:** Any existing administrator without enabled MFA will receive a challenge on login and must complete TOTP enrollment. Recovery codes are shown once; distribution and storage must follow the approved administrator onboarding process.
4. **Production environment validation:** Set `NODE_ENV=production`, a valid `.env`-free secret source, `DATABASE_URL`, distinct `MOBILE_JWT_SECRET` and `ADMIN_JWT_SECRET` each at least 32 characters, `MFA_ENCRYPTION_KEY` at least 32 characters and distinct from both JWT secrets, and `AUDIT_IP_SALT` at least 16 characters. Set `TRUST_PROXY_HOPS` to the exact trusted proxy hop count (default `0` means do not trust forwarded headers). Serve the Admin app and API behind TLS.
5. **Cookie/BFF cutover:** In production the BFF always sets `Secure` cookies; `ADMIN_COOKIE_SECURE=false` is ignored. Confirm HTTPS termination and cookie flags during smoke tests.
6. **Secret rotation procedure (operational, never commit values):**
   - Treat any secret that was ever present in a copied index/working tree as exposed; rotate the database credential and any JWT/MFA/audit secrets according to incident policy. This repository has no commit history containing `backend/.env`.
   - Generate replacement values in the managed secret store, deploy them, and remove superseded credentials.
   - Rotating `ADMIN_JWT_SECRET` invalidates existing access/challenge tokens; revoke all admin sessions as part of the rotation and require re-authentication.
   - Rotating `MFA_ENCRYPTION_KEY` currently makes existing encrypted TOTP secrets undecryptable because there is no key-version/key-ring support. Do not rotate it without a planned re-enrollment or a dual-key decrypt migration.
   - Rotating `AUDIT_IP_SALT` changes future IP hashes; document the cutoff for audit correlation.
7. **Rate limiting for scale:** Replace the default in-memory rate-limit store with a shared production store (for example Redis) before running multiple backend replicas. Keep the auth limiter stricter than the general API limiter and verify proxy hop configuration.
8. **Password recovery gate:** No email/SMTP provider or approved reset-token delivery infrastructure exists in `backend/package.json`, `backend/src/config/env.ts`, or `backend/.env.example`. No forgot-password endpoint was fabricated. Until that infrastructure and an approved reset-token design exist, use the authenticated change-password flow and a documented manual break-glass process; implement the reset workflow in a separately approved phase.
9. **Post-deploy verification:** Run login, MFA enroll/verify, challenge replay, revoked-session, step-up, lockout, rate-limit, password change, revoke-all, and logout smoke tests in staging before production exposure.

## 9. Remaining Risks and Unresolved Blockers

### AB-03 security residuals

- **Forgot-password/reset is not implemented** because no approved email delivery provider exists. Authenticated password change is implemented and tested; recovery of a forgotten password requires an approved infrastructure/process decision.
- **Rate limiting is single-instance** by default (`express-rate-limit` in-memory store). Multi-replica production deployment requires a shared store.
- **MFA encryption key rotation** has no key versioning; rotating `MFA_ENCRYPTION_KEY` requires planned re-enrollment or a dual-key migration.
- **JWT secret rotation** uses a single secret per domain with no `kid`/key ring; rotate only with coordinated admin session revocation.
- **Access/session lifetime:** Admin access tokens and sessions are fixed at 8 hours with no idle timeout or refresh rotation. A stolen live bearer token can be used until expiry unless revoked.
- **BFF cookie content:** The cookie is `HttpOnly`, `SameSite=Lax`, and forced `Secure` in production, but it contains the raw backend access token JSON rather than an opaque server-side session reference. A sealed/opaque session design is a future hardening step.
- **CSRF/Origin hardening:** `SameSite=Lax` is present, but explicit Origin/Sec-Fetch-Site validation on BFF mutations is not implemented in this phase.
- **TOTP replay window:** Step-up accepts the normal ±30-second TOTP window; the login challenge is single-use, but a valid TOTP could be replayed within its time window for step-up if an attacker already holds a live session. Last-used TOTP tracking is a future enhancement.
- **Session context:** Sessions record IP hash/user agent but do not enforce IP or user-agent binding (intentional for proxy/mobile behavior); revocation and expiry are the primary controls.
- **Administrative MFA reset/session UI:** Backend session listing/revocation exists (`GET /auth/sessions`, `DELETE /auth/sessions`, `DELETE /auth/sessions/:sessionId`), but the console UI for session management and MFA reset is not part of AB-03.

### Out-of-scope release blockers inherited from Phase 12D

These are not AB-03 authentication defects, but they prevent marking the Admin Console production-ready:

- **Critical:** `API-04` SUPPORT_AGENT self-grant of farm support access; `API-05` self-granted farm inspection.
- **High:** `RBAC-POLICY-01`, `RBAC-POLICY-02`, `RBAC-POLICY-04` financial/health/audit exposure to restricted roles; `PRIV-08` deleted-account reactivation.
- **Medium:** `API-21` duplicate campaign dispatch; `RBAC-POLICY-03` health exposure; `OPS-10` campaign targeting; `PRIV-03` farm subscription metadata exposure; `PRIV-07` deletion residual data; `PRIV-09` repeated terminal deletion decision.

## 10. Final Verdict

**AB-03 implementation and negative security tests: PASS (scoped authentication and session controls).**

**Admin Console production status: NOT PRODUCTION-READY / RELEASE GATE BLOCKED.**

Do not claim production readiness until the deployment prerequisites in Section 8 are completed, a decision and implementation for forgotten-password recovery is approved, and the remaining Phase 12D Critical/High authorization/privacy blockers are closed and re-verified. AB-03 stops here; AB-04 work has not been started.
