# PukurBondhu - Admin Authentication and Security Audit

> **AB-03 remediation update (2026-12-19):** The authentication findings in this AB-01 snapshot were remediated in AB-03. See `docs/implementation/admin-console/AB-03_ADMIN_AUTHENTICATION_SECURITY_REPORT.md` for the implementation, negative security test matrix, and verified results. Forgot/reset password remains gated on missing email delivery infrastructure, in-memory rate limiting remains a deployment constraint, and overall Admin Console release remains blocked by out-of-scope RBAC/privacy findings.

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Admin authentication, MFA, sessions, secrets, transport controls, rate limiting, and input/error handling
**Mode:** Read-only audit. Secret values were not printed or copied.

## 1. Executive Verdict

The Admin authentication foundation is **implemented but not production-safe**.

Verified strengths:

- Passwords are stored as per-password salted scrypt hashes and compared with `crypto.timingSafeEqual` (`backend/src/common/security/crypto.ts:8-30`).
- Admin JWT verification pins issuer `pukurbondhu-api`, audience `pukurbondhu-admin`, and HS256 (`crypto.ts:132-176`).
- Session tokens are opaque JWTs stored only as SHA-256 hashes in `AdminSession`; the guard checks session existence, admin binding, token hash, revocation, expiry, account status, and MFA policy (`backend/src/common/guards/admin-auth.guard.ts`).
- MFA supports TOTP (SHA1, 6 digits, 30s period, window 1), hashed recovery codes, and AES-256-GCM encrypted secrets (`crypto.ts:44-105`).
- Login lockout occurs after 5 failed password attempts for 15 minutes (`admin-auth.service.ts:90-94`).
- `helmet()` and CORS allowlisting are enabled (`backend/src/app.ts:47-59`).
- Production environment validation requires a database URL, distinct 32+ character mobile/admin JWT secrets, and a 32+ character MFA encryption key (`backend/src/config/env.ts:39-52`).

Verified release blockers:

- **P0 repository secret:** `backend/.env` is tracked in Git (`git ls-files --stage backend/.env` -> `100644`) and contains a `DATABASE_URL` credential. `backend/.gitignore` ignores only `.env*.local`, not `.env`.
- **P1 MFA defects:** `extractChallengeClaims()` verifies JWT signature but not `tokenType`; `enrollMfa()` does not verify the session is active, unrevoked, or unexpired; the challenge token is not bound to the session's `tokenHash` (`admin-auth.service.ts:40-47,198-246`). Phase 12D `AUTH-11`..`AUTH-13` fail.
- **P1 missing lifecycle controls:** no password recovery/reset/change endpoint and no privileged step-up verification.
- **P2 operational controls:** in-memory rate limiter with no `trust proxy` or shared store; no request timeouts; malformed/oversized JSON returns 500; unknown-email audit stores the email in `targetId`.

## 2. Verified Authentication Flow

### 2.1 Login

1. `POST /api/v1/admin/auth/login` validates email and password minimum length 8 (`admin-auth.validation.ts:3-6`), with `adminAuthRateLimiter` (15 requests / 15 minutes; 60 in test).
2. Unknown email writes `ADMIN_LOGIN_FAILED` with `targetId = normalizedEmail` and returns `ADMIN_BAD_CREDENTIALS` (`admin-auth.service.ts:50-69`).
3. Inactive account returns `ADMIN_ACCOUNT_INACTIVE`; active lockout returns `ADMIN_LOCKED`.
4. Failed password increments attempts; attempt 5 sets `lockedUntil = now + 15 minutes` and audits `ADMIN_LOGIN_LOCKED` (`admin-auth.service.ts:84-108`).
5. If the role requires MFA or MFA is enabled, a 5-minute session is created with `mfaVerified = false` and a `admin_mfa_challenge` JWT is issued (`admin-auth.service.ts:114-149`).
6. Otherwise an 8-hour access session is created, access token signed with `admin_access`, token hash stored, and `ADMIN_LOGIN_SUCCESS` audited (`admin-auth.service.ts:151-196`).

### 2.2 MFA Enrollment and Verification

- `POST /mfa/enroll` calls `extractChallengeClaims()`, loads the admin by `claims.sub`, requires MFA not already enabled, creates TOTP secret/recovery codes, encrypts the secret, stores hashes, and audits `ADMIN_MFA_ENROLL_STARTED` (`admin-auth.service.ts:198-235`).
- `POST /mfa/verify` calls `extractChallengeClaims()`, loads the session, checks session/admin/revocation/expiry, validates TOTP or recovery code, issues an 8-hour access token with `mfaVerified: true`, updates session token hash/expiry, consumes recovery code, touches last login, and audits `ADMIN_MFA_VERIFIED` (`admin-auth.service.ts:237-329`).

### 2.3 Protected Request Guard

`requireAdminAuth` (`backend/src/common/guards/admin-auth.guard.ts`) verifies:

- Bearer token signature/claims and `tokenType === admin_access`.
- `AdminSession` exists, belongs to `claims.sub`, matches SHA-256 token hash, is not revoked, and is not expired.
- Admin account is `ACTIVE`.
- If role requires MFA, MFA is enabled and both session and JWT `mfaVerified` are true.
- Builds `req.adminUser` with role code, permissions Set, session ID, and MFA state.

## 3. Findings

| ID | Priority | Finding | Evidence | Impact / Required action |
|---|---|---|---|---|
| `AB-AUTH-01` | P0 | Tracked `backend/.env` with database credential | `git ls-files --stage backend/.env`; `backend/.gitignore` | Untrack file, rotate credential, add `.env` to ignore, review history; do not print secret |
| `AB-AUTH-02` | P1 | MFA endpoints accept access tokens because `extractChallengeClaims()` does not enforce `tokenType === admin_mfa_challenge` | `admin-auth.service.ts:40-47`; `AUTH-11` | An access token can invoke MFA enroll/verify semantics; enforce exact token type and reject `admin_access` |
| `AB-AUTH-03` | P1 | MFA enrollment does not validate session active/unrevoked/unexpired or admin active status | `admin-auth.service.ts:198-235`; `AUTH-13` | Revoked/logged-out session can initiate enrollment; load session and enforce status/expiry/revocation |
| `AB-AUTH-04` | P1 | Challenge JWT is not bound to session `tokenHash`; session stores a random unused hash | `admin-auth.service.ts:119-137`; `AUTH-12` | Token substitution/replay window; store challenge token hash and compare on verify; consume/rotate challenge |
| `AB-AUTH-05` | P1 | No password recovery, reset, or change-password flow | Auth route inventory (`admin-auth.routes.ts`) | Admins cannot recover credentials safely; requires secure reset token, expiry, single use, audit, session revocation |
| `AB-AUTH-06` | P1 | No privileged step-up verification | `admin-auth.guard.ts`; route files | Support grants, staff/role changes, config, backup trigger, and future refunds lack fresh MFA assertion |
| `AB-AUTH-07` | P1 | `SUPPORT_AGENT` and `CONTENT_MANAGER` roles have `requiresMfa = false` | `backend/src/database/seed-rbac.ts:64-77` | Platform roles with data access lack MFA; require MFA for all platform roles |
| `AB-AUTH-08` | P2 | Unknown-email login writes email into audit `targetId` | `admin-auth.service.ts:57-63` | Unnecessary PII in audit; use hashed/non-identifying target or controlled security event storage |
| `AB-AUTH-09` | P2 | Rate limits are in-memory, per-process, and IP-based with no `trust proxy` | `rate-limiter.ts`; `app.ts` (no trust proxy) | Limits are unreliable behind reverse proxies or multiple instances; configure trusted proxy and shared store |
| `AB-AUTH-10` | P2 | No server request/body timeout policy | `server.ts`; `app.ts` | Slowloris/expensive query exposure; configure server and route timeouts |
| `AB-AUTH-11` | P2 | Malformed/oversized JSON returns 500; CORS rejection is not mapped to a precise error | `error-handler.ts`; `API-17`/`API-18` | Clients see incorrect status; handle `SyntaxError`/`entity.too.large` and CORS errors |
| `AB-AUTH-12` | P2 | Key-name-only audit redaction | `redact-sensitive.ts` | Secrets embedded in arbitrary strings can leak; add value-pattern scrubbing and DTO allowlists |
| `AB-AUTH-13` | P2 | JWT signing uses a single static HS256 secret with no rotation/kid or token version | `crypto.ts:132-176`; `env.ts` | Key rotation and global invalidation require secret change plus session revocation; plan keyring/rotation |
| `AB-AUTH-14` | P2 | Password policy is minimum 8 characters with no breach/compromise check or rotation policy | `admin-auth.validation.ts:3-6` | Weak credentials possible; enforce stronger policy and breached-password screening at credential set/reset |
| `AB-AUTH-15` | P2 | Session listing is limited to own last 25 sessions; no revoke-all or admin session oversight | `admin-auth.repository.ts`; `admin-auth.routes.ts` | Limited incident response; add revoke-all and security oversight with audit |
| `AB-AUTH-16` | P2 | Production secret validation is good, but development defaults exist and `.env` loading is automatic | `env.ts:5,60-68` | Ensure production cannot boot with defaults; fail closed and log configuration presence, never values |

## 4. Security Control Matrix

| Control | Status | Verified evidence / gap |
|---|---|---|
| Password hashing | `IMPLEMENTED AND VERIFIED` | Salted scrypt, constant-time compare (`crypto.ts:8-30`) |
| Password complexity | `PARTIALLY IMPLEMENTED` | Minimum 8 characters only (`admin-auth.validation.ts:3-6`) |
| Password recovery / change | `MISSING` | No route, token, or audit event |
| Login lockout | `IMPLEMENTED AND VERIFIED` | 5 failures -> 15-minute lock; `admin-auth.service.ts:90-94` |
| Distributed rate limiting | `PARTIALLY IMPLEMENTED` | In-memory `express-rate-limit`; no shared store or `trust proxy` (`rate-limiter.ts`, `app.ts`) |
| JWT signing and verification | `IMPLEMENTED AND VERIFIED` | HS256, pinned issuer/audience (`crypto.ts:132-176`) |
| Access token lifetime | `PARTIALLY IMPLEMENTED` | Login/verify issue 8-hour tokens (`admin-auth.service.ts:154-171,303-308`); default signer is 30m (`crypto.ts:151-153`); no refresh token |
| Session persistence and revocation | `IMPLEMENTED BUT DEFECTIVE` | DB session hash/expiry/revocation checks work; MFA enrollment bypasses session validation (`AUTH-13`) |
| MFA TOTP and recovery codes | `IMPLEMENTED BUT DEFECTIVE` | TOTP/recovery flow exists; token type/session binding defects (`AUTH-11`/`AUTH-12`) |
| MFA encryption at rest | `IMPLEMENTED AND VERIFIED` | AES-256-GCM with random 12-byte IV; key derived from env secret (`crypto.ts:44-71`) |
| MFA policy by role | `IMPLEMENTED BUT DEFECTIVE` | `SUPER_ADMIN`, `OPERATIONS_ADMIN`, `FINANCE_ADMIN` require MFA; `SUPPORT_AGENT` and `CONTENT_MANAGER` do not (`seed-rbac.ts`) |
| Privileged step-up | `MISSING` | No recent-MFA assertion or re-authentication middleware |
| CORS | `IMPLEMENTED AND VERIFIED` | Explicit origin allowlist, credentials true (`app.ts:48-59`); rejection mapping needs fix |
| Secure headers | `IMPLEMENTED AND VERIFIED` | `helmet()` global (`app.ts:47`) |
| JSON body limit | `IMPLEMENTED AND VERIFIED` | 1 MB limit (`app.ts:60`); error mapping defective (`API-18`) |
| Error response safety | `PARTIALLY IMPLEMENTED` | Unknown errors return generic 500 with requestId; malformed JSON and CORS are mishandled (`error-handler.ts`) |
| Request correlation | `IMPLEMENTED AND VERIFIED` | `x-request-id` accepted/generated and returned (`request-context.ts`) |
| Audit of auth events | `PARTIALLY IMPLEMENTED` | Login success/failure/lockout, MFA events, logout/revocation audited; unknown email PII issue; no password reset events |
| Secret management | `IMPLEMENTED BUT DEFECTIVE` | Runtime env validation exists; `backend/.env` tracked in Git (P0) |
| Production fail-closed config | `IMPLEMENTED AND VERIFIED` | Production requires DB/JWT/MFA secrets and distinct JWT secrets (`env.ts:39-52`); verify deployment does not set `NODE_ENV` incorrectly |

## 5. Phase 12D Evidence Alignment

The existing acceptance report (`docs/implementation/admin-console/ADMIN_FINAL_ACCEPTANCE_REPORT.md`) records:

- `AUTH-11` (High): MFA verification accepts access tokens / token type not enforced.
- `AUTH-12` (High): MFA challenge token not bound to session token hash.
- `AUTH-13` (High): revoked session can still initiate MFA enrollment.
- `API-17` (Medium): malformed JSON returns 500 instead of 400.
- `API-18` (Medium): oversized JSON returns 500 instead of 413.
- Session reuse after logout passed for protected APIs (`AUTH-09`) but failed for MFA enrollment (`AUTH-13`).

These are consistent with static inspection and must be closed before any production release.

## 6. Target Authentication and Security Architecture

### 6.1 MFA Challenge Binding

- Issue challenge JWT only from a password-verified login with a dedicated `admin_mfa_challenge` token type.
- Store the SHA-256 hash of the exact challenge token on the challenge session, with 5-minute expiry and single-use state.
- `enroll` and `verify` must reject `admin_access` tokens, validate token type, load the session, verify admin binding, verify challenge hash, verify not revoked/expired, verify admin `ACTIVE`, and consume/rotate the challenge after success.
- Bind challenge to a nonce or `jti` and reject replay.

### 6.2 Session and Token Lifecycle

- Keep short-lived access tokens (for example 15-30 minutes) plus rotating refresh sessions, or retain 8 hours only with explicit risk acceptance and idle timeout.
- Add `sessionVersion`/`tokenVersion` or per-session key rotation for global invalidation.
- Add revoke-all sessions for the current admin and privileged oversight/revoke for staff.
- On password reset/change, role change, status change, or MFA reset, revoke all target sessions transactionally.

### 6.3 Password Recovery and Step-Up

- Add forgot-password with single-use, hashed, short-lived reset tokens; always return generic responses; audit requests and completions; never reveal account existence.
- Require re-authentication (fresh TOTP within 5-10 minutes) for support grant approval, staff role changes, config changes, backup trigger/restore, audit export, and future refunds.
- Enforce stronger password policy (length 12+, breached-password screening, no reuse of current password).

### 6.4 Transport and Operational Hardening

- Set `app.set('trust proxy', <exact hop count>)` behind a known reverse proxy; never trust arbitrary `X-Forwarded-For`.
- Replace in-memory rate limits with a shared Redis-compatible store for multi-instance deployment; keep stricter per-account + per-IP auth limits.
- Configure server `headersTimeout`, `requestTimeout`, and route-level query timeouts.
- Handle body-parser errors: malformed JSON -> 400 `INVALID_JSON`; payload too large -> 413 `PAYLOAD_TOO_LARGE`.
- Add structured security event logging and alerting for lockouts, repeated denials, grant anomalies, and admin role changes.

### 6.5 Secret Hygiene

- Remove `backend/.env` from Git tracking, add `.env` and `.env.*` (except an explicit example file) to `.gitignore`, rotate the database credential and any other exposed secret, and review Git history/CI caches.
- Keep only `.env.example` with placeholder names and no values.
- Prefer a managed secret store in production; validate presence and length without logging values.

## 7. Requirement Classification

| Requirement | Classification |
|---|---|
| Admin login | `IMPLEMENTED AND VERIFIED` |
| Secure session management | `IMPLEMENTED BUT DEFECTIVE` |
| Session expiration | `IMPLEMENTED AND VERIFIED` |
| Logout and session revocation | `IMPLEMENTED AND VERIFIED` (with MFA enrollment bypass caveat) |
| MFA | `IMPLEMENTED BUT DEFECTIVE` |
| Password recovery | `MISSING` |
| Login attempt protection | `PARTIALLY IMPLEMENTED` |
| Admin account status | `IMPLEMENTED AND VERIFIED` |
| Privileged action verification | `MISSING` |
| Secret hygiene | `IMPLEMENTED BUT DEFECTIVE` |

## 8. Release Decision

Authentication security is **not approved for production**. `AB-AUTH-01` is an immediate stop-the-line repository/credential issue. `AB-AUTH-02` through `AB-AUTH-07` must be closed before exposing the Admin Console to any non-test environment.


