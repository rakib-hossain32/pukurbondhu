# PukurBondhu - Admin API Requirement Matrix

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Requirement-by-requirement assessment of the Admin API capabilities requested in the AB-01 brief
**Mode:** Read-only audit. Every classification uses one of the five required labels.

## 1. Summary

| Classification | Count |
|---|---:|
| `IMPLEMENTED AND VERIFIED` | 26 |
| `PARTIALLY IMPLEMENTED` | 29 |
| `MISSING` | 30 |
| `IMPLEMENTED BUT DEFECTIVE` | 10 |
| `NOT APPLICABLE` | 1 |

Total requirement rows: **96**. The counts are a planning aid; the tables below are authoritative. A capability is not marked verified solely because a route exists. Existing Phase 12D failures remain blockers.

## 2. Admin Authentication

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| Admin login | `IMPLEMENTED AND VERIFIED` | `POST /api/v1/admin/auth/login`; `admin-auth.service.ts:50-196`; scrypt verification and session creation | - |
| Secure session management | `IMPLEMENTED BUT DEFECTIVE` | `admin-auth.guard.ts` checks session, token hash, revocation, expiry, status; but MFA challenge token is not bound to session token hash and `AUTH-11`..`AUTH-13` fail | P1 |
| Session expiration | `IMPLEMENTED AND VERIFIED` | Access session 8h, MFA challenge 5m; guard compares `session.expiresAt`; `admin-auth.service.ts:154-160,303-307` | - |
| Logout | `IMPLEMENTED AND VERIFIED` | `POST /api/v1/admin/auth/logout` revokes current session and audits | - |
| Session revocation | `IMPLEMENTED AND VERIFIED` | `DELETE /api/v1/admin/auth/sessions/:sessionId`; staff role/status changes revoke target sessions; **caveat:** MFA enroll accepts revoked-session tokens (`AUTH-13`) | P1 caveat |
| MFA | `IMPLEMENTED BUT DEFECTIVE` | TOTP enrollment/verify/recovery codes exist; challenge token type/session binding and active-account checks fail (`AUTH-11`..`AUTH-13`) | P1 |
| Password recovery | `MISSING` | No forgot/reset/change-password route or token model | P1 |
| Login attempt protection | `PARTIALLY IMPLEMENTED` | 5 failed attempts -> 15-minute lockout (`admin-auth.service.ts:90-94`); in-memory IP rate limiter with no `trust proxy` (`rate-limiter.ts:16-26`) | P2 |
| Admin account status | `IMPLEMENTED AND VERIFIED` | Login and `requireAdminAuth` reject non-`ACTIVE` accounts; staff status endpoint exists | - |
| Privileged action verification | `MISSING` | No step-up re-authentication/MFA assertion for grants, refunds, staff changes, backup trigger, or configuration | P1 |

## 3. Platform Overview APIs

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| Platform summary | `PARTIALLY IMPLEMENTED` | `GET /dashboard/overview` returns counts and DAU/MAU; uses one broad permission and JS-side calculations | P1 |
| User statistics | `PARTIALLY IMPLEMENTED` | `GET /dashboard/user-analytics`; `activeSessions` actually counts users with `lastActiveAt`, not sessions/DAU; loads full user rows | P2 |
| Farm statistics | `PARTIALLY IMPLEMENTED` | `GET /dashboard/farm-analytics`; loads all ACTIVE farms and aggregates in JS | P2 |
| Subscription statistics | `PARTIALLY IMPLEMENTED` | `GET /dashboard/subscription-analytics`; plan/status counts and active MRR; no recognized revenue/refunds/outstanding | P1 |
| Revenue analytics | `MISSING` | `activeMrrBdt` is not recognized revenue; no subscription billing/payment/refund ledger | P1 |
| Registration trends | `PARTIALLY IMPLEMENTED` | User/farm series bucket by local date; lenient window and silent timezone fallback | P2 |
| Platform activity | `PARTIALLY IMPLEMENTED` | `GET /dashboard/recent-activities` returns recent audit rows including before/after; no unified activity model; leaks under dashboard permission | P1 |
| Operational alerts | `MISSING` | No alert rules, acknowledgement, escalation, or delivery history | P1 |
| System health metrics | `IMPLEMENTED BUT DEFECTIVE` | `GET /dashboard/system-health` exists, but is exposed to any `admin.dashboard.read` holder and lacks job/error detail; `/health` does not ping DB | P1 |
| Financial metrics authoritative | `MISSING` | No authoritative subscription payment/refund/revenue records; summing active `monthlyPriceBdt` is only a contracted MRR proxy | P1 |
| No fabricated/hardcoded dashboard statistics | `IMPLEMENTED AND VERIFIED` | Dashboard values come from Prisma queries or integration booleans; unavailable provider metrics are reported `NOT_CONFIGURED` with `value: null` | - |

## 4. User Management APIs

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| Paginated user listing | `IMPLEMENTED AND VERIFIED` | `GET /api/v1/admin/users/` with `page/pageSize` max 50 and total count | - |
| Search | `PARTIALLY IMPLEMENTED` | `q` searches `displayNameBn`/`displayNameEn` only; no phone/ID search | P2 |
| Filtering | `PARTIALLY IMPLEMENTED` | Status filter only; no date, role, farm, or verification filters | P2 |
| User details | `MISSING` | No `GET /users/:userId` detail endpoint | P1 |
| Verification | `MISSING` | No user verification model, status, or endpoint | P1 |
| Account suspension | `IMPLEMENTED AND VERIFIED` | `PATCH /users/:userId/status` with `SUSPENDED`; revokes active sessions transactionally and audits | - |
| Account restoration | `IMPLEMENTED BUT DEFECTIVE` | Reactivation works, but permits `DELETED -> ACTIVE` (`PRIV-08`) | P1 |
| Session revocation | `PARTIALLY IMPLEMENTED` | Revoked automatically on suspend; no user session listing or explicit per-user revoke API | P2 |
| User activity history | `MISSING` | No user-scoped audit/activity endpoint; generic audit log has no `targetId` filter | P1 |

## 5. Farm Management APIs

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| Paginated farm listing | `IMPLEMENTED AND VERIFIED` | `GET /api/v1/admin/farms/` with `page/pageSize` max 50 | - |
| Farm search and filters | `PARTIALLY IMPLEMENTED` | `q` (farm names) and `district` filters exist; no status, owner, subscription, verification, or date filters | P2 |
| Farm details | `MISSING` | No `GET /farms/:farmId` admin detail endpoint; only support inspection summary | P1 |
| Owner and member information | `MISSING` | No admin owner/member detail endpoint; support inspect intentionally redacts PII | P1 |
| Farm verification | `MISSING` | No verification state, evidence, reviewer, or endpoint | P1 |
| Farm status management | `MISSING` | No admin farm status mutation endpoint | P1 |
| Farm activity history | `MISSING` | No farm-scoped activity endpoint; generic audit log cannot filter by `targetId` | P1 |
| Strict farm-level tenant isolation | `IMPLEMENTED BUT DEFECTIVE` | Mobile farm scope guard enforces owner/member/pond scope; Admin self-grant allows `SUPPORT_AGENT` cross-tenant inspection (`API-04`/`API-05`) | P0 |

## 6. Subscription and Billing APIs

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| Plan management | `MISSING` | `SubscriptionPlan` is an enum; no plan catalog CRUD, pricing version, or entitlement management | P1 |
| Subscription listing | `PARTIALLY IMPLEMENTED` | `GET /subscriptions/` returns latest 50 only; no pagination, search, or filters | P1 |
| Subscription details | `MISSING` | No `GET /subscriptions/:farmId` detail with history/entitlements | P1 |
| Subscription status | `IMPLEMENTED AND VERIFIED` | `PATCH /subscriptions/:farmId` updates plan/status/price/endAt with reason and audit | - |
| Payment history | `MISSING` | No subscription payment/invoice model; existing `Payment` model belongs to farm sales, not platform billing | P1 |
| Payment reconciliation | `MISSING` | No gateway event import, reconciliation state, or mismatch workflow | P1 |
| Refund workflow | `MISSING` | No refund request, approval, ledger, or audit workflow | P1 |
| Billing analytics | `PARTIALLY IMPLEMENTED` | `subscription-analytics` counts plans/statuses and sums active `monthlyPriceBdt`; not recognized revenue or collections | P1 |
| Subscription event history | `MISSING` | No subscription event model; only generic audit rows on updates | P1 |
| Never treat frontend payment status as authoritative | `NOT APPLICABLE` | No subscription payment endpoint currently accepts a frontend payment status. This must be enforced as a rule when billing APIs are added. | - |

## 7. Content Management APIs

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| Species management | `IMPLEMENTED AND VERIFIED` | `GET/POST /content/species`; upsert by unique `code`; audited | - |
| Feed category management | `MISSING` | No Admin feed category API; feed products are mobile inventory domain data | P2 |
| Water quality reference data | `MISSING` | Species holds reference pH/DO values, but there is no water-quality reference management API | P2 |
| Educational content | `MISSING` | No article/guide/lesson model or Admin API | P1 |
| Expert-reviewed guidance | `MISSING` | No expert profile, review assignment, review state, or approval evidence | P1 |
| Content publishing | `PARTIALLY IMPLEMENTED` | Announcements support `isPublished`/`publishAt`; species upsert has no publish workflow | P1 |
| Content version history | `MISSING` | Updates overwrite records; no version/revision table or diff API | P2 |
| Draft/review/published/archived states | `PARTIALLY IMPLEMENTED` | Announcements/species expose limited publish flags; no full state machine or reviewer transitions | P1 |

## 8. Notification APIs

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| Notification creation | `PARTIALLY IMPLEMENTED` | Campaign create + dispatch creates `Notification` rows for up to 500 active users; no direct notification or template-based send API | P1 |
| Audience selection | `IMPLEMENTED BUT DEFECTIVE` | Campaign stores `targetRole`, `targetDistrict`, `targetPlan`, but dispatch ignores them and selects first 500 active users (`content.service.ts:117-145`) | P1 |
| Template management | `MISSING` | No notification template model or CRUD | P1 |
| Scheduling | `MISSING` | No scheduled dispatch time, worker, or scheduler | P1 |
| Delivery tracking | `PARTIALLY IMPLEMENTED` | Campaign records `sentAt`/delivered count; no per-recipient delivery state or provider receipt | P1 |
| Retry handling | `MISSING` | No retry queue, backoff, dead-letter, or idempotent dispatch key; repeat dispatch duplicates (`API-21`) | P1 |
| Notification history | `PARTIALLY IMPLEMENTED` | `GET /content/campaigns` returns latest 50 campaigns; no detail or per-user delivery history | P1 |

## 9. Support APIs

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| Ticket creation | `IMPLEMENTED BUT DEFECTIVE` | `POST /support/tickets` creates ticket, but number uses last 6 digits of epoch milliseconds and can collide; user/farm consistency is not validated | P2 |
| Ticket listing | `IMPLEMENTED AND VERIFIED` | `GET /support/tickets` with status filter and `page/pageSize` max 100; masked PII | - |
| Ticket assignment | `PARTIALLY IMPLEMENTED` | `PATCH /tickets/:ticketId` accepts `assignedAdminId`; does not verify assignee exists/active or belongs to support | P1 |
| Priority management | `IMPLEMENTED AND VERIFIED` | `PATCH /tickets/:ticketId` updates priority with audit | - |
| Status management | `IMPLEMENTED AND VERIFIED` | Enum-validated status updates; resolves/closes timestamps; audited | - |
| Internal notes | `IMPLEMENTED AND VERIFIED` | `POST /tickets/:ticketId/messages` supports `isInternalNote`; first public reply transitions status | - |
| Response history | `IMPLEMENTED AND VERIFIED` | Ticket detail includes ordered messages; no pagination | - |
| Support audit history | `PARTIALLY IMPLEMENTED` | Actions are written to generic `AdminAuditLog`; no support-specific history endpoint or `targetId` filter | P2 |

## 10. Monitoring APIs

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| API health | `PARTIALLY IMPLEMENTED` | `GET /monitoring/overview` pings DB and aggregates request metrics; `/api/v1/health` is liveness-only and does not check DB | P2 |
| Operational metrics | `PARTIALLY IMPLEMENTED` | Request sample, 5xx rate, average latency, sync counts; p95 computed in memory; no job metrics | P2 |
| Background job status | `MISSING` | No job queue/worker model, heartbeat, or status API | P1 |
| Synchronization failures | `IMPLEMENTED AND VERIFIED` | Counts FAILED/CONFLICT sync ops and returns top 25 failed sync rows | - |
| System errors | `MISSING` | No error-event store/list; only request 5xx rate exists | P1 |
| Storage information | `PARTIALLY IMPLEMENTED` | Attachment aggregate/storage summary exists; no disk/object-store capacity or lifecycle metrics | P2 |
| Integration health | `PARTIALLY IMPLEMENTED` | FCM/Sentry/Play Vitals/cloud backup report only CONFIGURED or NOT_CONFIGURED, not live probes | P2 |
| Expose only safe operational information | `IMPLEMENTED AND VERIFIED` | Monitoring response exposes counts/statuses, no secrets, raw env vars, or credentials | - |
| Never expose secrets/raw env/credentials | `IMPLEMENTED AND VERIFIED` | Static inspection of monitoring/backup/dashboard responses found no raw env values; tracked `backend/.env` is a separate repository P0 | - |

## 11. Admin Staff and Security APIs

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| Admin staff management | `PARTIALLY IMPLEMENTED` | List/create/role/status endpoints exist; no staff detail, password reset, or MFA reset | P1 |
| Admin role management | `PARTIALLY IMPLEMENTED` | Fixed five roles can be assigned; no role CRUD or permission matrix editing | P1 |
| Permission management | `MISSING` | Permission catalog is seeded code; no Admin API to grant/revoke permissions or create roles | P1 |
| Admin activity logs | `IMPLEMENTED AND VERIFIED` | `GET /audit-logs/` with action/targetType/result/page filters; append-only DB trigger | - |
| Security events | `PARTIALLY IMPLEMENTED` | Login failures, lockouts, permission denials, and support denials are audited; no dedicated security-event endpoint, alerting, or IP/device anomaly detection | P2 |
| Configuration management | `IMPLEMENTED AND VERIFIED` | Feature flags and settings GET/PUT are audited with before/after values; semantic validation is a P2 gap | - |
| Audit history | `IMPLEMENTED AND VERIFIED` | Append-only read/search API; missing targetId/date filters and retention policy are documented P2 gaps | - |

## 12. RBAC Boundary Requirements

| Requirement | Classification | Evidence / gap | Priority |
|---|---|---|---|
| Deny by default | `IMPLEMENTED AND VERIFIED` | `requireAdminPermission` rejects absent permission; all protected Admin routes use guard except auth bootstrap routes | - |
| Enforce authorization on server | `IMPLEMENTED AND VERIFIED` | Permissions loaded from DB role relations in `admin-auth.guard.ts`; not trusted from frontend | - |
| Separate platform roles from farm roles | `PARTIALLY IMPLEMENTED` | `AdminAccount`/`AdminRole`/`AdminPermission` are separate from `FarmRole`; however permissions use `admin.*` prefix and no explicit platform vs farm policy boundary beyond naming | P2 |
| Restrict sensitive actions | `IMPLEMENTED BUT DEFECTIVE` | Dashboard sensitive data uses broad read permission; support self-grant breaks sensitive-action restriction (`API-04`) | P0 |
| Prevent unauthorized privilege escalation | `PARTIALLY IMPLEMENTED` | Staff escalation guard and denial audit exist; `admin.staff.manage` is only SUPER_ADMIN, but no step-up verification or permission-edit audit | P1 |
| Validate object-level access | `IMPLEMENTED BUT DEFECTIVE` | Mobile farm scope and support grant checks exist; self-grant bypass breaks object-level farm access | P0 |
| Enforce tenant isolation | `IMPLEMENTED BUT DEFECTIVE` | Mobile app-layer scope is strong; Admin support inspection bypass is a verified cross-tenant breach | P0 |
| Log privileged actions | `IMPLEMENTED AND VERIFIED` | `writeAdminAuditLog` covers auth, grants, user/staff changes, subscriptions, content, config, backup, support | - |
| Do not rely on frontend role checks | `IMPLEMENTED AND VERIFIED` | Backend guards enforce permissions independently of the Admin UI | - |

## 13. Release Decision

The Admin API surface is **not production-ready**. The matrix contains 10 defective capabilities and 30 missing capabilities, including P0 tenant-isolation and repository-secret issues. Phase 12D acceptance remains denied. See `BACKEND_REFACTORING_ROADMAP.md` for ordered remediation.


