# PukurBondhu - Admin API Inventory

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Every Admin route actually mounted by `backend/src/app.ts`
**Mode:** Static read-only inspection. No endpoint was invented. Existing mobile/shared routes are outside this inventory except where noted.

## 1. Summary

| Metric | Verified count | Reference |
|---|---|---|
| Mounted Admin routers | 12 | `backend/src/app.ts:85-96` |
| Mounted Admin endpoints | **48** | Admin `*.routes.ts` files below |
| Mobile/shared route definitions | 47 | `backend/src/app.ts:75-113` and module route files |
| Inline health endpoint | 1 | `backend/src/app.ts:63` |
| Module route definitions | 95 | Sum of Admin (48) and mobile/shared (47) |
| Total mounted API route definitions | 96 | Module route definitions plus inline health |
| OpenAPI-documented Admin endpoints | 0 | No OpenAPI/Swagger artifact or route found |

Admin route prefix for all paths below: `/api/v1/admin`. All routes except `POST /api/v1/admin/auth/login`, `POST /api/v1/admin/auth/mfa/enroll`, and `POST /api/v1/admin/auth/mfa/verify` require a valid `Authorization: Bearer <admin_access_token>` and server-side Admin session validation by `requireAdminAuth` (`backend/src/common/guards/admin-auth.guard.ts`).

Common conventions:

- JSON body and query validation uses Zod; invalid input returns HTTP `422` with `VALIDATION_ERROR` and `fieldErrors` (`backend/src/common/validation/validate.ts`).
- Authorization is server-side through `requireAdminPermission(code)` and denies by default.
- Responses generally include `requestId`; error shape is `{ code, message, fieldErrors?, details?, requestId }`.
- Pagination conventions are inconsistent: users/farms use `page/pageSize` max 50; support/audit use `page/pageSize` max 100; several endpoints return fixed `take: 50` lists without pagination; dashboard uses `days/from/to/tz`; monitoring uses `hours`.
- There is no Admin request idempotency middleware. `runWithIdempotency` is used only in mobile expenses/feed/farms modules.

## 2. Authentication (`/api/v1/admin/auth`)

Route file: `backend/src/modules/admin/auth/admin-auth.routes.ts` (7 routes). Controller: `controllers/admin-auth.controller.ts`. Service: `services/admin-auth.service.ts`.

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 1 | `POST` | `/api/v1/admin/auth/login` | None | None | `AdminLoginSchema`; `adminAuthRateLimiter` (15 requests / 15 min; test 60) | `200` with `{ requiresMfa, mfaEnrolled?, challengeToken?, accessToken?, sessionId?, admin?, requestId }`; 5 failed passwords lock account 15 minutes; unknown email writes normalized email to audit `targetId` |
| 2 | `POST` | `/api/v1/admin/auth/mfa/enroll` | Bearer token checked manually | None | `adminAuthRateLimiter`; no body schema | Starts TOTP enrollment and returns `{ otpauthUri, secretBase32, recoveryCodes, requestId }`; **DEFECT:** accepts access tokens and tokens from revoked sessions (`AUTH-11`..`AUTH-13`) |
| 3 | `POST` | `/api/v1/admin/auth/mfa/verify` | Bearer token checked manually | None | `MfaVerifySchema`; `adminAuthRateLimiter` | Verifies TOTP or single-use recovery code and returns 8-hour `accessToken`; **DEFECT:** does not require `tokenType === admin_mfa_challenge` and challenge token is not bound to session `tokenHash` |
| 4 | `GET` | `/api/v1/admin/auth/me` | `requireAdminAuth` | None | None | Returns sanitized current Admin profile and permission/role context |
| 5 | `GET` | `/api/v1/admin/auth/sessions` | `requireAdminAuth` | None | None | Returns own last 25 sessions (repository `take: 25`) |
| 6 | `POST` | `/api/v1/admin/auth/logout` | `requireAdminAuth` | None | None | Revokes current session (`revokedAt`) and writes audit event |
| 7 | `DELETE` | `/api/v1/admin/auth/sessions/:sessionId` | `requireAdminAuth` | None | UUID param via controller/params helper | Revokes own session, or another admin session when actor has `admin.staff.manage`; audits `ADMIN_SESSION_REVOKED` |

Missing Auth endpoints: password change, password recovery/reset, MFA reset by another privileged admin, privileged step-up verification, admin session revoke-all.

## 3. Dashboard (`/api/v1/admin/dashboard`)

Route file: `backend/src/modules/admin/dashboard/dashboard.routes.ts` (6 routes). Router-level guard: `requireAdminAuth` + `requireAdminPermission(admin.dashboard.read)`.

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 8 | `GET` | `/api/v1/admin/dashboard/overview` | `requireAdminAuth` | `admin.dashboard.read` | `DashboardWindowQuerySchema` (`days` 1..365, `from`, `to`, `tz`) | Counts users/farms/ponds/cycles/subscriptions, DAU/MAU from `lastActiveAt`, new registrations, failed syncs, API error rate from metric logs |
| 9 | `GET` | `/api/v1/admin/dashboard/user-analytics` | `requireAdminAuth` | `admin.dashboard.read` | `DashboardWindowQuerySchema` | Loads users created in window and buckets registrations; `activeSessions` actually counts those users with `lastActiveAt` in window, not sessions/DAU |
| 10 | `GET` | `/api/v1/admin/dashboard/farm-analytics` | `requireAdminAuth` | `admin.dashboard.read` | `DashboardWindowQuerySchema` | Loads all ACTIVE farms, groups by `districtBn`, buckets new farms by local date; returns active pond/cycle counts |
| 11 | `GET` | `/api/v1/admin/dashboard/subscription-analytics` | `requireAdminAuth` | `admin.dashboard.read` | None | Groups all subscriptions by plan/status; `activeMrrBdt` sums `monthlyPriceBdt` where `status = ACTIVE`; not recognized revenue |
| 12 | `GET` | `/api/v1/admin/dashboard/system-health` | `requireAdminAuth` | `admin.dashboard.read` | None | DB ping latency, API metrics last 1h, sync failed/conflict counts, latest backup, provider configured/not configured flags |
| 13 | `GET` | `/api/v1/admin/dashboard/recent-activities` | `requireAdminAuth` | `admin.dashboard.read` | `DashboardWindowQuerySchema` | Returns recent audit logs including `beforeJson`/`afterJson`; **DEFECT:** does not require `admin.audit.read` (`RBAC-POLICY-04`) |

All six routes share one broad permission; finance, monitoring, and audit data leak to roles that should not receive them (`RBAC-POLICY-01/02/03/04`).

## 4. Users (`/api/v1/admin/users`)

Route file: `backend/src/modules/admin/users/users.routes.ts` (4 routes).

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 14 | `GET` | `/api/v1/admin/users/` | `requireAdminAuth` | `admin.users.read` | `ListAdminUsersQuerySchema`: `q` (display names only), `status`, `page`, `pageSize` max 50 | Masked phones, account summary, owned farm/member counts, `total/page/pageSize`; no phone search or user detail |
| 15 | `GET` | `/api/v1/admin/users/deletion-requests` | `requireAdminAuth` | `admin.users.read` | None | Latest 50 deletion requests only; no pagination; masked PII |
| 16 | `POST` | `/api/v1/admin/users/deletion-requests/:requestId/decision` | `requireAdminAuth` | `admin.users.manage` | `DeletionDecisionSchema`: `APPROVED`, `REJECTED`, `EXECUTED`; UUID param | `EXECUTED` anonymizes core `User` PII and revokes sessions; **DEFECTS:** repeated `EXECUTED` accepted (`PRIV-09`); farms/subscriptions/members remain linked (`PRIV-07`); no retention workflow |
| 17 | `PATCH` | `/api/v1/admin/users/:userId/status` | `requireAdminAuth` | `admin.users.manage` | `UpdateUserStatusSchema`: `ACTIVE`, `SUSPENDED`, `DELETION_PENDING`, `DELETED`; UUID param | Suspension revokes sessions; **DEFECT:** allows `DELETED -> ACTIVE` reactivation (`PRIV-08`); audit action always `USER_REACTIVATED` unless `SUSPENDED` |

## 5. Farms (`/api/v1/admin/farms`)

Route file: `backend/src/modules/admin/farms/farms.routes.ts` (3 routes).

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 18 | `GET` | `/api/v1/admin/farms/` | `requireAdminAuth` | `admin.farms.read` | `ListAdminFarmsQuerySchema`: `q`, `district`, `page`, `pageSize` max 50 | Farm summary list; no status filter; **DEFECT:** exposes subscription `plan`/`status` to `SUPPORT_AGENT` (`PRIV-03`); no farm detail |
| 19 | `POST` | `/api/v1/admin/farms/:farmId/support-access-grants` | `requireAdminAuth` | `admin.support.manage` | `CreateSupportGrantSchema` (`targetAdminId`, `farmId`, optional `ticketId`/`durationMinutes`, `reason`) | Creates time-limited `SupportAccessGrant`; **CRITICAL DEFECT:** `SUPPORT_AGENT` self-grants because permission is held by that role (`API-04`); no self-grant/independent-approver check; no ticket-farm consistency validation |
| 20 | `GET` | `/api/v1/admin/farms/:farmId/support-inspect` | `requireAdminAuth`, `requireSupportFarmAccessGrant` | `admin.farms.support_inspect` | `x-support-reason` header >= 8 chars; UUID `farmId` | Returns limited operational farm/pond/sync summary (owner/finance fields not selected; sync `errorMessage` returned unredacted); `SUPPORT_AGENT` must hold active unexpired grant for that farm; SUPER/OPERATIONS only need reason; no grant revoke API; no farm detail/verification/status/activity APIs |

## 6. Subscriptions (`/api/v1/admin/subscriptions`)

Route file: `backend/src/modules/admin/subscriptions/subscriptions.routes.ts` (2 routes).

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 21 | `GET` | `/api/v1/admin/subscriptions/` | `requireAdminAuth` | `admin.subscriptions.read` | None | Returns latest 50 subscriptions; no pagination, filtering, searching, or plan summary aggregation |
| 22 | `PATCH` | `/api/v1/admin/subscriptions/:farmId` | `requireAdminAuth` | `admin.subscriptions.manage` | `UpdateSubscriptionSchema`: `plan`, `status`, `endAt`, `monthlyPriceBdt`, `reason`; UUID `farmId` | Updates one subscription per farm (unique `farmId`); audited before/after; no payment, refund, invoice, reconciliation, billing analytics, or subscription event history |

## 7. Content (`/api/v1/admin/content`)

Route file: `backend/src/modules/admin/content/content.routes.ts` (7 routes). Router-level guards: `requireAdminAuth` + `requireAdminPermission(admin.content.manage)`.

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 23 | `GET` | `/api/v1/admin/content/species` | `requireAdminAuth` | `admin.content.manage` | None | Lists species catalog; no pagination/draft workflow |
| 24 | `POST` | `/api/v1/admin/content/species` | `requireAdminAuth` | `admin.content.manage` | `UpsertSpeciesSchema` | Upsert by species `code`; audited; no separate publish/review/archive states or version history |
| 25 | `GET` | `/api/v1/admin/content/announcements` | `requireAdminAuth` | `admin.content.manage` | None | Latest 50 announcements; no pagination/filtering |
| 26 | `POST` | `/api/v1/admin/content/announcements` | `requireAdminAuth` | `admin.content.manage` | `CreateAnnouncementSchema` | Creates announcement; `isPublished`/`publishAt` fields supported; audited; no draft/review/archive workflow |
| 27 | `GET` | `/api/v1/admin/content/campaigns` | `requireAdminAuth` | `admin.content.manage` | None | Latest 50 campaigns; no delivery history/detail endpoint |
| 28 | `POST` | `/api/v1/admin/content/campaigns` | `requireAdminAuth` | `admin.content.manage` | `CreateCampaignSchema` | Creates campaign with `targetRole`, `targetDistrict`, `targetPlan` fields; audited |
| 29 | `POST` | `/api/v1/admin/content/campaigns/:campaignId/dispatch` | `requireAdminAuth` | `admin.content.manage` | UUID `campaignId` | Fetches first 500 active users; **DEFECTS:** ignores `targetRole`/`targetDistrict`/`targetPlan`; repeat dispatch creates duplicate notifications (`API-21`); marks `SENT` only if FCM configured else `PARTIAL_NOT_CONFIGURED` |

Missing Content capabilities: dedicated feed categories, water-quality reference management, educational content and expert review, publishing state machine/versioning, scheduling, templates, delivery retry/history.

## 8. Support (`/api/v1/admin/support`)

Route file: `backend/src/modules/admin/support/support.routes.ts` (5 routes). Router-level guards: `requireAdminAuth` + `requireAdminPermission(admin.support.manage)`.

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 30 | `GET` | `/api/v1/admin/support/tickets` | `requireAdminAuth` | `admin.support.manage` | `ListSupportTicketsQuerySchema`: `status`, `page`, `pageSize` max 100 | Ticket list with masked user PII; no assignee/priority/date filters |
| 31 | `POST` | `/api/v1/admin/support/tickets` | `requireAdminAuth` | `admin.support.manage` | `CreateTicketSchema` | Creates ticket; ticket number `TCK-${Date.now().toString().slice(-6)}` (collision risk); SLA `+4h`; no validation that user/farm relationship is consistent |
| 32 | `GET` | `/api/v1/admin/support/tickets/:ticketId` | `requireAdminAuth` | `admin.support.manage` | UUID `ticketId` | Ticket detail with messages; no dedicated support audit history endpoint |
| 33 | `PATCH` | `/api/v1/admin/support/tickets/:ticketId` | `requireAdminAuth` | `admin.support.manage` | `UpdateTicketSchema`: assignment, priority, status, CSAT | Updates ticket; audit before/after; assignee existence/active status not validated; no SLA breach reporting |
| 34 | `POST` | `/api/v1/admin/support/tickets/:ticketId/messages` | `requireAdminAuth` | `admin.support.manage` | `ReplyTicketSchema` | Adds public reply or internal note; first non-internal reply sets `firstRepliedAt` and status `IN_PROGRESS`; audited |

## 9. Monitoring (`/api/v1/admin/monitoring`)

Route file: `backend/src/modules/admin/monitoring/monitoring.routes.ts` (1 route).

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 35 | `GET` | `/api/v1/admin/monitoring/overview` | `requireAdminAuth` | `admin.monitoring.read` | `MonitoringOverviewQuerySchema`: `hours` clamped 1..168 | Computes p95 in memory from all request logs in window; sync status groupBy; failed sync top 25; attachment aggregate; latest backup; storage; crash-free/ANR only `CONFIGURED`/`NOT_CONFIGURED` with `value: null`; missing background jobs, system error list, richer integration health |

## 10. Configuration (`/api/v1/admin/configuration`)

Route file: `backend/src/modules/admin/configuration/configuration.routes.ts` (4 routes). Router-level guards: `requireAdminAuth` + `requireAdminPermission(admin.config.manage)`.

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 36 | `GET` | `/api/v1/admin/configuration/flags` | `requireAdminAuth` | `admin.config.manage` | None | Lists feature flags |
| 37 | `PUT` | `/api/v1/admin/configuration/flags` | `requireAdminAuth` | `admin.config.manage` | `UpsertFeatureFlagSchema` | Upserts flag with rollout bounds; audited before/after; no versioning |
| 38 | `GET` | `/api/v1/admin/configuration/settings` | `requireAdminAuth` | `admin.config.manage` | None | Lists application configuration |
| 39 | `PUT` | `/api/v1/admin/configuration/settings` | `requireAdminAuth` | `admin.config.manage` | `UpsertConfigSchema` | Upserts setting; value validated only as JSON object; audited before/after; no semantic schema/versioning/operator settings |

## 11. Staff and Security (`/api/v1/admin/staff`)

Route file: `backend/src/modules/admin/staff/staff.routes.ts` (5 routes). Every route requires `requireAdminAuth` and `requireAdminPermission(admin.staff.manage)` (seeded only to `SUPER_ADMIN`).

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 40 | `GET` | `/api/v1/admin/staff/` | `requireAdminAuth` | `admin.staff.manage` | None | Lists Admin staff; excludes credential fields; no pagination |
| 41 | `GET` | `/api/v1/admin/staff/roles` | `requireAdminAuth` | `admin.staff.manage` | None | Lists fixed five roles and permission catalog |
| 42 | `POST` | `/api/v1/admin/staff/` | `requireAdminAuth` | `admin.staff.manage` | `CreateStaffSchema` | Creates staff; blocks creating `SUPER_ADMIN` escalation without policy; audited |
| 43 | `PATCH` | `/api/v1/admin/staff/:adminId/role` | `requireAdminAuth` | `admin.staff.manage` | `UpdateStaffRoleSchema`; UUID param | Changes role; escalation guard for `SUPER_ADMIN`; revokes target sessions; audited |
| 44 | `PATCH` | `/api/v1/admin/staff/:adminId/status` | `requireAdminAuth` | `admin.staff.manage` | `UpdateStaffStatusSchema`; UUID param | Suspends/reactivates staff; blocks self-suspend; revokes target sessions; audited |

Missing Staff capabilities: Admin detail, permission editing/role-permission CRUD, password reset, MFA reset, own-profile edit, API-key or service-account management.

## 12. Audit Logs (`/api/v1/admin/audit-logs`)

Route file: `backend/src/modules/admin/audit-logs/audit-logs.routes.ts` (1 route).

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 45 | `GET` | `/api/v1/admin/audit-logs/` | `requireAdminAuth` | `admin.audit.read` | `ListAuditLogsQuerySchema`: `action` contains, `targetType` exact, `result`, `page`, `pageSize` max 100 | Read/search only; returns `beforeJson`/`afterJson`; missing `targetId`, date range, actor, requestId filters; no export/retention API |

## 13. Backup (`/api/v1/admin/backup`)

Route file: `backend/src/modules/admin/backup/backup.routes.ts` (3 routes).

| # | Method | Path | Auth / guard | Permission | Validation / extras | Response / behavior notes |
|---|---|---|---|---|---|---|
| 46 | `GET` | `/api/v1/admin/backup/status` | `requireAdminAuth` | `admin.backup.read` | None | Returns provider configured/not-configured state, total recorded runs, and latest backup record |
| 47 | `GET` | `/api/v1/admin/backup/history` | `requireAdminAuth` | `admin.backup.read` | None | Latest 50 backup records |
| 48 | `POST` | `/api/v1/admin/backup/trigger` | `requireAdminAuth` | `admin.backup.manage` | None | Records `VERIFIED` only when `CLOUD_BACKUP_BUCKET` is configured, else `NOT_CONFIGURED`; no actual upload/verification; audited; no restore, scheduling, or retention execution |

## 14. Endpoint Gap Summary

| Requested capability | Existing endpoint(s) | Status |
|---|---|---|
| Admin login, MFA, sessions, logout | Auth #1-#7 | Present but MFA defects and no recovery/change password |
| Platform summary and stats | Dashboard #8-#13 | Present with over-broad permission and JS aggregation |
| User list/search/filter/suspend/restore | Users #14, #17 | Partial; no detail, verification, session admin, activity history |
| Farm list/search/filter/details/owner/member/verify/status/activity | Farms #18-#20 | Only list and support inspect; missing details/verification/status/activity |
| Subscription list/detail/status/billing/payment/refund/history | Subscriptions #21-#22 | Partial; only list and update, no billing/payment/refund/history |
| Content species/feed/water/education/publishing/versioning | Content #23-#29 | Partial; species/announcements/campaigns only |
| Notifications templates/scheduling/delivery/retry/history | Content #27-#29 | Partial; create/list/dispatch only, targeting ignored, duplicates possible |
| Support tickets/assignment/priority/status/notes/history | Support #30-#34 | Mostly present; audit history only via generic audit log, assignee validation missing |
| Monitoring health/metrics/jobs/sync/errors/storage/integrations | Monitoring #35 | Partial; no background jobs, system error list, integration detail |
| Admin staff/roles/permissions/activity/security/config/audit | Staff #40-#44, Config #36-#39, Audit #45 | Partial; no permission editing, password/MFA reset, security event endpoint |
| Backup status/history/trigger | Backup #46-#48 | Stub/record only; no real backup, restore, scheduling, retention |

## 15. Verification Boundary

- All 48 routes were counted from actual mounted `*.routes.ts` files and `backend/src/app.ts:85-96`.
- No route, query parameter, permission, or response field in this inventory is proposed or invented; proposed capabilities are labeled missing/partial.
- Runtime behavior for Critical/High defects is corroborated by `docs/implementation/admin-console/ADMIN_FINAL_ACCEPTANCE_REPORT.md` and Phase 12D audit scripts under `backend/tests/manual/`.



