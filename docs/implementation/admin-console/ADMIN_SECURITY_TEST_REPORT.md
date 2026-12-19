# PukurBondhu Admin Console — Security Test Report

> **AB-03 update (2026-12-19):** Current regression evidence is **18 backend test files / 54 tests passing**, with dedicated AB-03 auth suites `tests/08-ab03-admin-auth-security.test.ts` and `tests/09-ab03-admin-auth-negative.test.ts` (11 tests total). The matrix below is retained as the Phase 12B historical baseline; see `AB-03_ADMIN_AUTHENTICATION_SECURITY_REPORT.md` for the current authentication test matrix and residual release blockers.

> **AB-04 update (2026-12-19):** AB-04 adds the 8-test platform RBAC/authorization suite (`tests/10-ab04-platform-rbac-authorization.test.ts`, 8/8 pass). Current security suites: auth 15/15, API 25/25, RBAC 172/172, operations 26/26, integration 9/9, rate-limit 1/1. The full backend suite is currently 77/77 across 21 files; backend typecheck, lint, build, and Prisma validation pass. See `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md`.

**Run date:** 2026-12-18 · **Command:** `npm test` in `backend/` (Vitest 4.1.12 + PGlite PostgreSQL 16 + Supertest)

## 1. Overall Result

```text
Test Files  14 passed (14)
     Tests  33 passed (33)
```

Supporting commands: `npm run typecheck` PASS, `npm run lint` PASS, `npm run build` PASS, `npm run prisma:validate` PASS.

## 2. Security Verification Matrix

| # | Security property | Verified behaviour | Test(s) | Result |
|---|---|---|---|---|
| 1 | Mobile OTP login & token lifecycle | OTP never leaked in response, `deliveryStatus: NOT_CONFIGURED` without SMS provider; wrong OTP 401; refresh token rotates; logout revokes session immediately (401) | `tests/02` | PASS |
| 2 | Admin credential auth | scrypt password verification; wrong password 401; 5 failures → 403 `ADMIN_LOCKED` | `tests/03` | PASS |
| 3 | Admin MFA enforcement | Privileged roles get `requiresMfa: true`; challenge token rejected on protected endpoints (403); enroll + TOTP verify issues access token | `tests/03`, harness | PASS |
| 4 | Cross-domain token isolation | Mobile token on admin dashboard → 401; admin token on `/api/v1/farms` → 401 | `tests/03` | PASS |
| 5 | Session revocation | Listed sessions; DELETE session → subsequent `/admin/auth/me` 401 | `tests/03` | PASS |
| 6 | 5 admin roles RBAC | All 5 roles seeded/authenticated; role-specific allow/deny verified | `tests/04` | PASS |
| 7 | Privilege escalation attempts | SUPPORT attempting staff create → 403; OPS subscription change → 403; CONTENT reading users/audit → 403; SUPPORT on content/config/backup → 403; denials audited `PERMISSION_ESCALATION_ATTEMPT` | `tests/04`, `tests/05` | PASS |
| 8 | Cross-farm tenant isolation | Owner B cannot read/act on Farm A; worker pond scope enforced; sync pull excludes other farms' data | `tests/02` | PASS |
| 9 | Financial privacy | Worker forbidden from expenses (403) and financial summary (403); worker sync payload has empty `expenses`/`sales`; P&L excludes inventory purchase double-count | `tests/02` | PASS |
| 10 | MFA challenge token misuse | Challenge token on `/admin/dashboard/overview` → 403 `MFA_VERIFICATION_REQUIRED` | `tests/03` | PASS |
| 11 | PII minimization | Admin users list masks phone (`***`), raw phone absent; support ticket user phone absent/masked; staff list omits `passwordHash` & `secretEncrypted` | `tests/04`, `tests/05` | PASS |
| 12 | Reason-gated farm inspection | Without grant → 403; with time-limited grant + `x-support-reason` → 200 with `FINANCE_AND_OWNER_PII_REDACTED`, no sales data | `tests/04` | PASS |
| 13 | Account deletion (PDPA) | User deletion request blocks user (403); admin EXECUTED anonymises phone (`deleted:<id>`), status `DELETED`, sessions revoked | `tests/04` | PASS |
| 14 | Audit immutability | Direct SQL UPDATE/DELETE on `admin_audit_logs` raises append-only error; `audit_events` same trigger | `tests/01` | PASS |
| 15 | DB constraint hardening | `feature_flags.rolloutPercent=120` rejected by CHECK constraint | `tests/01` | PASS |
| 16 | Admin API input validation | Invalid announcement/ticket-status/flag payloads → 422 `VALIDATION_ERROR` with `fieldErrors` | `tests/05` | PASS |
| 17 | Unauthenticated access | `/admin/monitoring/overview` without token → 401 | `tests/05` | PASS |
| 18 | Honest external integration state | Monitoring/backup/content report `NOT_CONFIGURED` for unconfigured providers; never fabricate | `tests/04`, `tests/05` | PASS |
| 19 | Architecture guardrails | No Prisma/Zod/audit logic in routes; no Prisma in controllers/services; no Express in repositories; all modules layered | `tests/06` | PASS |

## 3. Not Tested Because Not Configured

The following are intentionally reported `NOT_CONFIGURED` and were **not** integration-tested against live providers (per Phase 12B honesty rule):

- SMS OTP gateway (`SMS_OTP_PROVIDER_URL`, `SMS_OTP_API_KEY`)
- FCM push delivery (`FCM_SERVICE_ACCOUNT_JSON`) — only in-app notification creation is verified (`inAppDeliveredCount: 1`, `pushStatus: NOT_CONFIGURED`)
- S3/object storage upload
- Sentry crash-free sessions and Google Play Android Vitals
- Cloud backup bucket (`CLOUD_BACKUP_BUCKET`)
- Google Play Billing

## 4. Regression Evidence (Workspace-wide)

| Workspace | Check | Result |
|---|---|---|
| `backend/` | typecheck, lint, build, prisma validate, 33 tests | PASS |
| `mobile/` | `tsc --noEmit`, 13/13 domain/SQLite/offline suites | PASS |
| `admin/` | `tsc --noEmit`, lint, `next build` (16 static routes) | PASS |
| repo root | `node tests/verify-pukurbondhu.mjs` (15 suites, 124 persona renders) | PASS |

## 5. Residual Security Notes (Not Blocking Phase 12B)

- Rate limiting uses express-rate-limit's default in-memory store; production multi-replica deployments should switch to a shared store (e.g. Redis).
- Phase 12C implemented the admin frontend authentication flow (password + TOTP MFA, HTTP-only session cookie, sanitized post-login redirect, hard-navigation logout) and session-aware Overview access; full page-level wiring for the remaining admin modules is Phase 12D. Backend enforcement is complete and tested.
- No commits exist in the git repository yet; documentation and code should be committed together for traceability.
