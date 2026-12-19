# PukurBondhu Backend — Security Architecture Report

**Date:** 2026-12-18 · **Scope:** `backend/` authentication, authorization, tenancy, privacy and audit enforcement.

## 1. Trust Boundaries

Two strictly separated principals share one API:

| Principal | Token secret | JWT audience | Token type | Session TTL |
|---|---|---|---|---|
| Mobile user | `MOBILE_JWT_SECRET` | `pukurbondhu-mobile` | `mobile_access` | 1 hour access (refresh rotation) |
| Admin user | `ADMIN_JWT_SECRET` | `pukurbondhu-admin` | `admin_access` / `admin_mfa_challenge` | 8 hours access; 5 min MFA challenge |

Cross-domain token use is rejected (`03-admin-auth-mfa-and-sessions.test.ts`). Production start-up fails if `DATABASE_URL` is missing, either JWT secret is < 32 chars, secrets are identical, or `MFA_ENCRYPTION_KEY` is < 32 chars (`config/env.ts`).

## 2. Mobile Authentication

- `POST /api/v1/auth/request-otp` — hashed OTP challenge, never returned in responses, honest `deliveryStatus: NOT_CONFIGURED` until SMS provider credentials are configured; rate limited (10 requests / 10 minutes per IP in production, 50 in test).
- `POST /api/v1/auth/verify-otp` — verifies challenge, issues access + refresh tokens; creates user/farm profile; revokes nothing prematurely.
- Refresh tokens rotate on each use; `POST /api/v1/auth/logout` revokes the session server-side so the token immediately returns 401.
- OTP brute force lockout and short challenge expiry are enforced in `auth.service.ts`.

## 3. Administrative Authentication

1. **Password:** `scrypt` with 16-byte random salt, 64-byte key, `timingSafeEqual` comparison.
2. **Lockout:** 5 consecutive failures → account locked 15 minutes (`ADMIN_LOCKED` 403); every failure audited.
3. **MFA (mandatory for `SUPER_ADMIN`, `OPERATIONS_ADMIN`, `FINANCE_ADMIN`):**
   - TOTP (SHA-1, 6 digits, 30 s, ±1 window) via `otpauth`.
   - Secret encrypted at rest with AES-256-GCM (`encryptMfaSecret` / `decryptMfaSecret`); never returned after enrollment.
   - 4 single-use recovery codes stored only as SHA-256 hashes.
   - Login issues a 5-minute `admin_mfa_challenge` token that can access **only** `/mfa/enroll` and `/mfa/verify`; protected routes reject it with 403 `MFA_VERIFICATION_REQUIRED`.
   - Successful MFA sets `mfaVerified=true` on the session and issues the 8-hour access token.
4. **Sessions:** `AdminSession` stores SHA-256 token hash, IP hash, user-agent, expiry, revocation reason. `GET /admin/auth/sessions`, `DELETE /admin/auth/sessions/:sessionId` (self or `admin.staff.manage`), `POST /admin/auth/logout`.
5. **Auth rate limit:** 15 attempts / 15 min per IP in production (60 in test) on all auth/MFA endpoints.

## 4. Authorization (RBAC)

- **5 roles × 15 permissions** seeded in `database/seed-rbac.ts` (full matrix in `docs/implementation/admin-console/ADMIN_RBAC_VERIFICATION.md`).
- `requireAdminAuth` validates signature, audience, session existence, token-hash match, expiry, revocation, account status and MFA completion on every request — no reliance on frontend hiding.
- `requireAdminPermission(code)` returns 403 `ADMIN_PERMISSION_DENIED` and writes a `PERMISSION_ESCALATION_ATTEMPT` audit row with `result=DENIED`.
- Mobile authorization uses `requireFarmAction(...)` backed by `farm-scope.guard.ts`: resolves membership per farm, enforces worker pond assignment scope, blocks financial reads/writes for workers/managers, and rejects cross-farm resource IDs.

## 5. Privacy & Data Minimization

- Admin user/ticket responses expose only `maskedPhone`; raw `phone`, `passwordHash`, `secretEncrypted`, `tokenHash`, recovery-code hashes are absent from all DTOs/mappers.
- Audit `before`/`after` payloads pass through `redactSensitiveObject`, which replaces keys matching `password|secret|token|authorization|cookie|otp|recovery|jwt` with `[REDACTED]` and masks phone-like keys.
- Client IP addresses are stored only as HMAC-SHA-256 hashes (`AUDIT_IP_SALT`, truncated to 32 hex chars).
- **Reason-gated farm inspection:** a `SupportAccessGrant` is required (`requireSupportFarmAccessGrant`): target admin + farm + optional ticket + expiry (15–240 min) + `x-support-reason` header; the inspect endpoint returns a finance/PII-redacted view and audits both grants (`SUPPORT_ACCESS_GRANTED`) and inspection attempts (`FARM_SUPPORT_INSPECT` / `FARM_SUPPORT_INSPECT_DENIED`).
- **Account deletion (PDPA):** user requests deletion (`DELETE /api/v1/account`), admin decides `APPROVED|REJECTED|EXECUTED`; `EXECUTED` anonymises phone/name, marks status `DELETED`, revokes active sessions inside one transaction; decision audited.

## 6. Transport & Platform Hardening

- `helmet()` security headers; `x-powered-by` disabled.
- CORS allowlist from `CORS_ALLOWED_ORIGINS` with `credentials: true`; unknown origins rejected.
- JSON body capped at `1mb`.
- Rate limits: general `/api/v1` 180 req/min per IP; mobile OTP 10/10 min; admin auth 15/15 min (higher ceilings in `NODE_ENV=test` only).
- Central error handler hides internals; auth tokens are never logged.
- `requestContextMiddleware` attaches a request ID to responses and structured logs for traceability.

## 7. External Integration Honesty

SMS OTP gateway, object storage (S3), FCM push, Sentry crash-free sessions, Google Play Android Vitals, cloud backup bucket and Google Play Billing are **NOT_CONFIGURED** in this environment. APIs report `NOT_CONFIGURED` explicitly and never fabricate success. They must be configured and verified before being claimed complete.

## 8. Verification Summary

All security tests pass (`npm test`: 14 files / 33 tests), including: cross-domain token rejection, MFA enforcement, lockout, session revocation, RBAC matrix for all 5 roles, escalation attempts, support-inspection reason gating, PII masking, audit immutability, cross-farm isolation and financial blackouts. Details: `TEST_AND_VERIFICATION_REPORT.md` and `docs/implementation/admin-console/ADMIN_SECURITY_TEST_REPORT.md`.
