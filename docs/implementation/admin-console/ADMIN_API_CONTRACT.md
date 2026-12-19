# PukurBondhu Admin Console - API Contract (AB-10 + AB-08 current)

**Last updated:** 2026-12-19
**Base URL:** `http://<host>:4000/api/v1/admin`
**Auth:** `Authorization: Bearer <adminAccessToken>` on every endpoint except `/auth/login`, `/auth/mfa/enroll`, and `/auth/mfa/verify`. MFA endpoints accept only a short-lived `admin_mfa_challenge` bearer token.
**Request trace:** optional `x-request-id` request header; responses always include `requestId`.

## 1. Common Conventions

- **Success:** JSON payload + `requestId`.
- **Error envelope:** `{ "code": "...", "message": "...", "fieldErrors"?: { "field": "..." }, "requestId": "..." }`.
- **Status codes:** 200 OK, 201 Created, 401 Unauthenticated, 403 Forbidden/permission denied, 404 Not found, 409 Conflict, 422 Validation error, 429 Rate limited.
- **Pagination:** `{ <items>, total, page, pageSize, requestId }`.
- **Validation:** Zod body/query schemas; failures return 422 `VALIDATION_ERROR` with `fieldErrors`.
- **Authorization:** all permissions are loaded from PostgreSQL role-permission rows on every request. Client-supplied roles, permissions, or headers are never trusted.
- **Step-up:** routes marked `step-up` require `POST /auth/step-up` within the last 10 minutes (`stepUpVerifiedAt` in `/auth/me`).
- **Money:** legacy display fields remain numbers where published (`activeMrrBdt`); canonical analytics and all billing endpoints expose exact 2-decimal strings.
- **Idempotency:** billing, subscription, and campaign-dispatch mutations accept an optional `Idempotency-Key`; the same key and payload replays the stored response, while the same key with a different payload returns `409 CONFLICT`.

## 2. Authentication (`/auth`)

| Method and path | Access / rate limit | Body | Success response |
|---|---|---|---|
| `POST /auth/login` | Public; auth rate limit | `{ email, password (8-200) }` | 200 `{ requiresMfa: true, mfaEnrolled, challengeToken, expiresInSeconds: 300, requestId }` |
| `POST /auth/mfa/enroll` | `admin_mfa_challenge` token; auth rate limit | None | 200 `{ otpauthUri, secretBase32, recoveryCodes[8], requestId }` |
| `POST /auth/mfa/verify` | `admin_mfa_challenge` token; auth rate limit | `{ code (6-32) }` (TOTP or recovery code) | 200 `{ accessToken, sessionId, admin, requestId }` |
| `GET /auth/me` | Authenticated | - | 200 `{ admin: { id, email, displayName, roleCode, requiresMfa, mfaVerified, mfaVerifiedAt, stepUpVerifiedAt, permissions[] }, requestId }` |
| `GET /auth/sessions` | Authenticated | - | 200 `{ sessions: [{ id, mfaVerified, stepUpVerifiedAt, userAgent, expiresAt, revokedAt, revocationReason, createdAt }], requestId }` |
| `POST /auth/logout` | Authenticated | - | 200 `{ success: true, requestId }`; current session revoked |
| `DELETE /auth/sessions` | Authenticated | - | 200 `{ success: true, requestId }`; all own sessions revoked |
| `DELETE /auth/sessions/:sessionId` | Authenticated; self or `platform.staff.manage` | - | 200 `{ success: true, requestId }` |
| `POST /auth/step-up` | Authenticated; auth rate limit | `{ code (6-32) }` | 200 `{ stepUpVerifiedAt, expiresInSeconds, requestId }` |
| `POST /auth/password/change` | Authenticated + step-up; auth rate limit | `{ currentPassword, newPassword (min 12, different) }` | 200 `{ success: true, requestId }`; all own sessions revoked |

Challenge tokens are single-use, bound to an active unrevoked unexpired session, and rejected on all protected admin endpoints. Access tokens are rejected by `/mfa/enroll` and `/mfa/verify`. All five Admin roles require MFA.

## 3. Dashboard (`/dashboard`)

Shared query params: `days` (1-365, default 30; invalid falls back to 30 for legacy compatibility), `from` / `to` (ISO-8601, inclusive, validated; malformed/reversed/>365-day span returns 422), `tz` (validated IANA timezone, default `Asia/Dhaka`). Response `window = { from, to, days, timezone }`. `from`/`to` filter UTC timestamps inclusively; series buckets are local dates in `tz`.

| Endpoint | Permission | Extra query | Response (in addition to `window`/`requestId`) |
|---|---|---|---|
| `GET /dashboard/overview` | `platform.dashboard.read`; per-domain permissions gate fields | shared | `isEmpty`, `metrics` gated by `platform.users.read` (`registeredUsers`, `dailyActiveUsers`, `monthlyActiveUsers`, `newRegistrations`), `platform.farms.read` (`activeFarms`, `registeredPonds`, `activeCultureCycles`), `platform.subscriptions.read` (`activeSubscriptions`, `trialSubscriptions`), `platform.monitoring.read` (`failedSyncCount`, `failedSyncCountInWindow`, `apiErrorRatePct`, `apiSampleCount`) |
| `GET /dashboard/user-analytics` | `platform.users.read` | shared | `totalActiveUsers`, `isEmpty`, `series: [{ date, registrations, activeUsers, activeSessions }]` |
| `GET /dashboard/farm-analytics` | `platform.farms.read` | shared | `totalActiveFarms`, `totalActivePonds`, `totalActiveCycles`, `isEmpty`, `byDistrict: [{ district, count }]`, `registrationsSeries: [{ date, count }]` |
| `GET /dashboard/subscription-analytics` | `platform.billing.analytics.read` | none | `totalSubscriptions`, `activeMrrBdt`, `currency`, `contractedMrr`, `collectedRevenue: null`, `recognizedRevenue: null`, `revenueDataStatus: "NO_BILLING_LEDGER"`, `isEmpty`, `byPlan`, `byStatus`, `byCurrency` |
| `GET /dashboard/system-health` | `platform.monitoring.read` | none | `database`, `api`, `sync`, `backups`, `externalProviders` (each provider status `CONFIGURED` or `NOT_CONFIGURED`) |
| `GET /dashboard/recent-activities` | `platform.audit.read`; `beforeJson`/`afterJson` require `platform.audit.details.read` | `limit` (1-50, default 10) | `isEmpty`, `activities: AdminAuditLogDto[]` |

AB-05 contract notes:

- Subscription MRR is contracted monthly recurring revenue from `ACTIVE` subscriptions at current `monthlyPriceBdt`; it is not collected or recognized revenue.
- Subscription currency is derived from `farms.currency`; mixed-currency books are reported via `byCurrency` and never summed into one number.
- Dashboard analytics use bounded SQL aggregates; unauthorized domain queries are skipped.

## 4. Users (`/users`)

| Method and path | Permission | Input | Response |
|---|---|---|---|
| `GET /users` | `platform.users.read` | Query: `q` (display names only), `status`, `page`, `pageSize` (1-50, default 20) | `{ users: [{ id, maskedPhone, displayNameBn, displayNameEn, locale, activeRole, status, lastActiveAt, createdAt, ownedFarmCount, membershipCount }], total, page, pageSize }` |
| `GET /users/deletion-requests` | `platform.users.deletion.review` | - | `{ deletionRequests: AdminDeletionRequestDto[] }` (masked phone) |
| `POST /users/deletion-requests/:requestId/decision` | `platform.users.deletion.review` + step-up | `{ decision: APPROVED\|REJECTED\|EXECUTED, reviewNote (5-400) }` | `{ deletionRequest }`; row-locked transaction; terminal requests and duplicate approval return 409; EXECUTED anonymizes user/memberships/OTP phones, archives owned farms, cancels active subscriptions with events, revokes sessions, and audits atomically |
| `GET /users/:userId` | `platform.users.detail.read` | - | `{ user }`; `suspendedReason` only with `platform.users.suspend`; `farms` only with `platform.farms.read`; `latestDeletionRequest` only with `platform.users.deletion.review`; masked phone only |
| `POST /users/:userId/verification` | `platform.users.verify` + step-up | `{ decision: VERIFIED\|REJECTED, evidenceReference (3-500), reason (5-400) }` | 201 `{ verification }`; append-only `platform_verification_records` + audit; deleted/pending-deletion users return 409 |
| `GET /users/:userId/sessions` | `platform.users.sessions.read` | - | `{ sessions }`; latest 100 with computed `ACTIVE\|REVOKED\|EXPIRED`; no token hash or refresh token |
| `POST /users/:userId/sessions/revoke` | `platform.users.sessions.revoke` + step-up | `{ sessionId?: UUID, reason (5-300) }` | `{ revocation: { revokedCount, scope, sessionId } }`; session must belong to `userId`; omitted ID revokes all active; repeat/no-op does not duplicate audit |
| `GET /users/:userId/activity` | `platform.users.activity.read` | Query: `page`, `pageSize` (1-100, default 25) | `{ activities, total, page, pageSize }`; user-target and linked deletion-request audit rows; `beforeJson`/`afterJson` only with `platform.audit.details.read` |
| `PATCH /users/:userId/status` | `platform.users.suspend` for `SUSPENDED`; `platform.users.restore` for `ACTIVE`; both require step-up | `{ status: ACTIVE\|SUSPENDED, reason (5-300) }` | `{ user: { id, maskedPhone, displayNameBn, status } }`; same-status is an idempotent no-op; `DELETED` and `DELETION_PENDING` return 409; suspension revokes sessions |

## 5. Farms and Support Access (`/farms`)

| Method and path | Permission | Input / headers | Response |
|---|---|---|---|
| `GET /farms` | `platform.farms.read` | Query: `q` (farm names), `district`, `status` (`ACTIVE\|ARCHIVED`), `page`, `pageSize` (1-50) | `{ farms, total, page, pageSize }`; `subscription: { plan, status }` is included only with `platform.subscriptions.read` |
| `GET /farms/:farmId` | `platform.farms.detail.read` | - | `{ farm }`; no `coordinates`; `addressBn` and masked `owner` only with `platform.farms.members.read`; `subscription` only with `platform.subscriptions.read`; includes latest verification |
| `GET /farms/:farmId/members` | `platform.farms.members.read` | - | `{ farmId, owner, members }`; masked phones; `isOwner` computed from membership `userId === ownerUserId` |
| `POST /farms/:farmId/verification` | `platform.farms.verify` + step-up | `{ decision: VERIFIED\|REJECTED, evidenceReference (3-500), reason (5-400) }` | 201 `{ verification }`; append-only evidence + audit; does not change `Farm.status` |
| `PATCH /farms/:farmId/status` | `platform.farms.status.manage` + step-up | `{ status: ACTIVE\|ARCHIVED, reason (5-300) }` | `{ farm: { id, nameBn, nameEn, status, version, updatedAt } }`; same-status no-op; `ARCHIVED -> ACTIVE` requires latest `VERIFIED` record and non-deleted owner; version increments on transition |
| `GET /farms/:farmId/activity` | `platform.farms.activity.read` | Query: `page`, `pageSize` (1-100, default 25) | `{ activities, total, page, pageSize }`; newest-first union of farm-target `admin_audit_logs` and `audit_events`; details only with `platform.audit.details.read`; text/JSON redacted |
| `GET /farms/:farmId/support-access-grants` | `platform.support.grant.read` | - | `{ grants }` (latest 50; expired pending/approved rows reported as `EXPIRED`) |
| `POST /farms/:farmId/support-access-grants` | `platform.support.grant.request` + step-up | `{ targetAdminId, ticketId (required), durationMinutes (15-240, default 60), reason (8-300) }` | 201 `{ grant }`; target must be active and hold `platform.support.inspect`; target != requester; ticket must belong to farm and be active |
| `POST /farms/:farmId/support-access-grants/:grantId/approve` | `platform.support.grant.approve` + step-up | `{ reason (8-300) }` | 200 `{ grant }`; requester != approver != target; pending/unexpired; ticket/farm still valid |
| `POST /farms/:farmId/support-access-grants/:grantId/revoke` | `platform.support.grant.revoke` + step-up | `{ reason (8-300) }` | 200 `{ grant }`; terminal grants return 409 |
| `GET /farms/:farmId/support-inspect` | `platform.support.inspect` + step-up + approved grant | Header `x-support-reason` (minimum 8 chars) | `{ redactionPolicy: "FINANCE_AND_OWNER_PII_REDACTED", farm }`; requires active approved, unrevoked, unexpired, ticket-bound grant for this admin + farm and an active ticket |

AB-06 lifecycle notes:

- User statuses remain `ACTIVE | SUSPENDED | DELETION_PENDING | DELETED`; `DELETED` is terminal and `PATCH /users/:userId/status` cannot restore it.
- Farm statuses remain `ACTIVE | ARCHIVED`; verification decisions are append-only evidence records and do not create a new farm status.
- `SUPPORT_AGENT` has no `platform.farms.detail.read`, so farm access remains through the AB-04 grant-bound `support-inspect` workflow only.
- Unknown/non-UUID path identifiers return 422; unknown UUID resources return 404; forged body fields such as `roleCode`, `permissions`, `ownerUserId`, or `status` are ignored.

## 6. Subscriptions (`/subscriptions`)

| Method and path | Permission | Input | Response |
|---|---|---|---|
| `GET /subscriptions` | `platform.subscriptions.read` | Query: `q`, `plan`, `status`, `page`, `pageSize` (1-100) | `{ subscriptions, total, page, pageSize }`; `monthlyPriceBdt`/`currency` only with `platform.billing.read` |
| `GET /subscriptions/:farmId` | `platform.subscriptions.read` | - | `{ subscription, farm, planCatalog, history, billingSummary? }`; billing summary and price/amount fields only with `platform.billing.read` |
| `GET /subscriptions/:farmId/events` | `platform.subscriptions.read` | Query: `page`, `pageSize` (1-100) | `{ events, total, page, pageSize }`; amounts/currency only with `platform.billing.read` |
| `PATCH /subscriptions/:farmId` | `platform.subscriptions.manage` + step-up | `{ plan?, status?, endAt? (ISO/null), monthlyPriceBdt? (non-negative, <=2 dp), reason (5-300) }`; optional `Idempotency-Key` header | `{ subscription }`; status-transition validation, active billing-plan check inside transaction, event history + audit |

## 7. Content (`/content`)

Base path: `/api/v1/admin/content`. All routes require admin authentication and server-loaded `platform.*` permissions. Every mutation requires recent step-up authentication. Deliveries and mutations are audited; content mutations also write immutable revision rows in the same transaction.

| Method and path | Permission | Body / query | Success response and rules |
|---|---|---|---|
| `GET /content/species` | `platform.content.read` | - | 200 `{ species }`; includes `lifecycleState` and `version` |
| `POST /content/species` | `platform.content.manage` + step-up | `{ code, nameBn, nameEn, scientificName, category, referencePhMin?, referencePhMax?, referenceDoMinMgL?, advisoryNotesBn?, advisorySource, isPublished, changeNote? }` | 201 `{ species }`; upsert by normalized code; existing `PUBLISHED`/archived content is rejected with 409. `isPublished=true` retains the legacy direct-publish compatibility path with revision and audit records |
| `PATCH /content/species/:speciesId` | `platform.content.manage` + step-up | Mutable species fields, `expectedVersion?`, `changeNote?` | 200 `{ species }`; only `DRAFT`/`REJECTED` content may be edited; optimistic version check; pH min must not exceed max |
| `POST /content/species/:speciesId/submit-review` | `platform.content.manage` + step-up | `{ note? }` | 200 `{ species }`; `DRAFT`/`REJECTED` -> `IN_REVIEW` |
| `POST /content/species/:speciesId/review` | `platform.content.manage` + step-up | `{ decision: "APPROVE" \| "REJECT", note? }` | 200 `{ species }`; `IN_REVIEW` -> `APPROVED`/`REJECTED`; rejection requires a note |
| `POST /content/species/:speciesId/publish` | `platform.content.manage` + step-up | `{ note? }` | 200 `{ species }`; `APPROVED` -> `PUBLISHED`; sets `isPublished=true` |
| `POST /content/species/:speciesId/archive` | `platform.content.manage` + step-up | `{ reason (3-400) }` | 200 `{ species }`; `PUBLISHED` -> `ARCHIVED`; clears publication and sets entity status `ARCHIVED` |
| `GET /content/species/:speciesId/revisions` | `platform.content.read` | Query: `limit` (1-100, default 50) | 200 `{ revisions }`; newest version first; immutable snapshots |
| `GET /content/announcements` | `platform.content.read` | - | 200 `{ announcements }`; latest 50 with lifecycle and version |
| `POST /content/announcements` | `platform.content.manage` + step-up | `{ titleBn, titleEn, bodyBn, bodyEn, category?, audienceRole?, isPublished? (default false), expiresAt? }` | 201 `{ announcement }`; creates `DRAFT` or, with legacy `isPublished=true`, `PUBLISHED`; expiry must be in the future |
| `PATCH /content/announcements/:announcementId` | `platform.content.manage` + step-up | Editable fields, `expiresAt? (ISO/null)`, `expectedVersion?`, `changeNote?` | 200 `{ announcement }`; only `DRAFT`/`REJECTED` content may be edited; expiry must be in the future |
| `POST /content/announcements/:announcementId/submit-review` | `platform.content.manage` + step-up | `{ note? }` | 200 `{ announcement }`; `DRAFT`/`REJECTED` -> `IN_REVIEW` |
| `POST /content/announcements/:announcementId/review` | `platform.content.manage` + step-up | `{ decision: "APPROVE" \| "REJECT", note? }` | 200 `{ announcement }`; rejection requires a note |
| `POST /content/announcements/:announcementId/publish` | `platform.content.manage` + step-up | `{ note? }` | 200 `{ announcement }`; `APPROVED` -> `PUBLISHED`; expired announcements return 409 |
| `POST /content/announcements/:announcementId/archive` | `platform.content.manage` + step-up | `{ reason (3-400) }` | 200 `{ announcement }`; `PUBLISHED` -> `ARCHIVED`; clears publication |
| `GET /content/announcements/:announcementId/revisions` | `platform.content.read` | Query: `limit` (1-100, default 50) | 200 `{ revisions }`; immutable snapshots |
| `GET /content/campaigns` | `platform.content.read` | - | 200 `{ campaigns }`; latest 50 with persisted audience criteria, count, hash, and push status |
| `GET /content/campaigns/:campaignId` | `platform.content.read` | - | 200 `{ campaign, deliverySummary, pushProvider }`; delivery counts grouped by channel and status |
| `POST /content/campaigns` | `platform.content.manage` + step-up | `{ titleBn, titleEn, bodyBn, bodyEn, targetRole? (default ALL), targetDistrict?, targetPlan? }` | 201 `{ campaign }`; criteria strings are length-validated and normalized; an unknown role or plan matches no user and produces a zero-recipient audience (never widens to all users) |
| `POST /content/campaigns/:campaignId/audience-preview` | `platform.content.manage` + step-up | - | 200 `{ preview: { campaignId, criteria, recipientCount, breakdownByRole, audienceHash, generatedAt, pushProvider } }`; stores count/hash/timestamp and audits |
| `POST /content/campaigns/:campaignId/dispatch` | `platform.notifications.send` + step-up | `{ expectedAudienceHash? }`; optional `Idempotency-Key` header | 200 `{ campaign, replayed }`; rejects stale preview hash or mismatched expected hash with 409; atomic claim from `DRAFT`/`SCHEDULED`; creates in-app notifications and delivery ledger rows in one transaction; no 500-recipient cap |
| `GET /content/campaigns/:campaignId/deliveries` | `platform.content.read` | Query: `channel` (`IN_APP`/`PUSH`), `status`, `page`, `pageSize` (1-100) | 200 `{ deliveries, total, page, pageSize }`; `userId` is `null` unless caller also holds `platform.users.read`; `recipientRef` is a one-way reference; provider errors are redacted |
| `POST /content/campaigns/:campaignId/retry-push` | `platform.notifications.send` + step-up | - | 200 `{ campaign, requeuedCount }`; requeues `FAILED`/`DEAD_LETTER`/`NOT_CONFIGURED` push rows only when a verified push provider is available; current FCM integration returns 409 `PUSH_PROVIDER_NOT_CONFIGURED` |

Content lifecycle states are `DRAFT`, `IN_REVIEW`, `APPROVED`, `REJECTED`, `PUBLISHED`, and `ARCHIVED`. Allowed transitions are `DRAFT|REJECTED -> IN_REVIEW`, `IN_REVIEW -> APPROVED|REJECTED`, `APPROVED -> PUBLISHED`, and `PUBLISHED -> ARCHIVED`. Every transition increments `version` and appends an immutable `content_revisions` row plus a transactional `admin_audit_logs` row.

Campaign audience selection is explicit and criteria-preserving: only `ACTIVE` users are eligible; district/plan filters require an `ACTIVE` farm owned by the user or an `ACTIVE` accepted membership; plan filters require an `ACTIVE` or `TRIALING` subscription with the requested plan. Duplicate users are collapsed. The audience hash is SHA-256 over version 1, normalized criteria, and sorted user IDs.

Delivery ledger states are `PENDING`, `PROCESSING`, `DELIVERED`, `RETRY_PENDING`, `FAILED`, `DEAD_LETTER`, and `NOT_CONFIGURED`. Retryable failures use bounded exponential backoff (5 attempts by default; 60s base, 3600s cap; provider `Retry-After` respected up to the cap). A campaign is `SENT` only when all delivery outcomes are successful (or there are zero recipients with `pushStatus=NOT_APPLICABLE`). When FCM is unavailable, in-app notifications are delivered but the campaign remains `PARTIAL_NOT_CONFIGURED`; presence of FCM environment variables never marks push delivery or the campaign `SENT`.

## 8. Support (`/support`)

| Method and path | Permission | Input | Response |
|---|---|---|---|
| `GET /support/tickets` | `platform.support.tickets.read` | Query: `status`, `page`, `pageSize` (1-100) | `{ tickets, total, page, pageSize }`; masked user phone, farm, assigned admin |
| `POST /support/tickets` | `platform.support.tickets.create` | `{ userId?, farmId?, subject, category?, channel?, priority?, initialMessage }` | 201 `{ ticket }`; collision-safe server-generated `ticketNumber`; user/farm consistency enforced; deleted users rejected |
| `GET /support/tickets/:ticketId` | `platform.support.tickets.read` | - | `{ ticket }`; internal-note messages omitted unless caller also holds `platform.support.tickets.notes` |
| `PATCH /support/tickets/:ticketId` | `platform.support.tickets.assign` if changing `assignedAdminId`; `platform.support.tickets.update` for `priority`, `status`, `csatScore` | `{ assignedAdminId?, priority?, status?, csatScore?, reason }` | `{ ticket }`; assignee must be active and hold `platform.support.tickets.read`; status transitions validated; terminal statuses set `resolvedAt` and revoke ticket-bound grants |
| `POST /support/tickets/:ticketId/messages` | `platform.support.tickets.notes` for internal notes, otherwise `platform.support.tickets.reply` | `{ body, isInternalNote (default false) }` | 201 `{ message }`; first non-internal reply sets `firstRepliedAt` and `IN_PROGRESS`; RESOLVED/CLOSED tickets reject messages with 409 `SUPPORT_TICKET_NOT_ACTIVE` |

Ticket numbers are generated by the server as `TCK-YYYYMMDD-XXXXXXXX` using 4 cryptographically random bytes (8 uppercase hex characters). The service retries up to five times on a unique-constraint collision (`P2002`) and returns 409 if allocation still fails. Callers cannot supply a ticket number.

Creation validates referenced records before writing:

- Missing `farmId` returns 404; missing or `DELETED` `userId` returns 404.
- If both `userId` and `farmId` are supplied, the user must be the farm owner or an active farm member with `status = ACTIVE` and `inviteStatus = ACCEPTED`; otherwise 403 `SUPPORT_TICKET_FARM_MISMATCH`.
- An assigned administrator must be `ACTIVE` and hold `platform.support.tickets.read`; otherwise 404 or 403 `SUPPORT_TICKET_ASSIGNEE_INVALID`.
- `initialMessage` and the ticket row are created atomically with the `SUPPORT_TICKET_CREATED` audit row. The initial message sender is `FARMER` when `userId` is supplied and `ADMIN` otherwise. Initial SLA due time is 4 hours after creation.

Allowed status transitions (same-status updates are accepted as no-ops; invalid transitions return 409 `SUPPORT_TICKET_INVALID_TRANSITION`):

| From | Allowed next statuses |
|---|---|
| `OPEN` | `WAITING`, `IN_PROGRESS`, `SNOOZED`, `RESOLVED`, `CLOSED` |
| `WAITING` | `OPEN`, `IN_PROGRESS`, `SNOOZED`, `RESOLVED`, `CLOSED` |
| `IN_PROGRESS` | `OPEN`, `WAITING`, `SNOOZED`, `RESOLVED`, `CLOSED` |
| `SNOOZED` | `OPEN`, `WAITING`, `IN_PROGRESS`, `RESOLVED`, `CLOSED` |
| `RESOLVED` | `OPEN`, `IN_PROGRESS`, `CLOSED` |
| `CLOSED` | `OPEN` |

Entering `RESOLVED` or `CLOSED` sets `resolvedAt` if absent (a `RESOLVED -> CLOSED` transition preserves the original timestamp); reopening to an active status clears `resolvedAt`. In the same transaction as entering a terminal status, all `PENDING` and `APPROVED` grants bound to the ticket are set to `REVOKED` with `revokedAt`, `revokedByAdminId`, and a ticket-referencing revocation reason, and one `SUPPORT_ACCESS_REVOKED` audit row is written per grant. Internal notes do not mark first reply or change ticket status.

Support mutations are audited as `SUPPORT_TICKET_CREATED`, `SUPPORT_TICKET_UPDATED`, and `SUPPORT_TICKET_REPLIED`. Farm support inspection continues to require `platform.support.inspect`, an `x-support-reason` header of at least 8 characters, and an approved, unexpired, unrevoked ticket-bound grant whose ticket belongs to the same farm and is still in an active status (`OPEN`, `WAITING`, `IN_PROGRESS`, `SNOOZED`). Denied inspections are audited as `FARM_SUPPORT_INSPECT_DENIED`; successful inspections as `FARM_SUPPORT_INSPECT`.

## 9. Monitoring (`/monitoring`)

`GET /monitoring/overview?hours=<n>` requires `platform.monitoring.read`; `CONTENT_MANAGER` and `SUPPORT_AGENT` do not hold this permission. `hours` is clamped `1..168`; non-numeric/0 falls back to 24. All windowed metrics use the rolling `[now - hours, now]` UTC interval, and `generatedAt` is the UTC upper bound of that interval. Lifetime totals remain lifetime counters.

The service probes database connectivity first with a 2-second timeout. If the probe fails, the endpoint returns HTTP 200 with `status: "DEGRADED"`, `degradedComponents: ["database"]`, `databaseHealth.status: "DOWN"`, and every database-derived section marked `UNAVAILABLE` or `UNKNOWN` rather than presenting zero-valued data as healthy. After a successful probe, independent metric queries run in parallel with `Promise.allSettled`; a failed query marks that component in `degradedComponents` and the response remains `DEGRADED` while other measured metrics are still returned.

All counts are aggregated in PostgreSQL rather than loading tables into JavaScript. `apiLatency` and `apiErrorRate` come from `api_request_metric_logs`; `syncQueue` from `sync_operations`; `storageUsage` from `attachments`; `backupStatus` from `backup_records`; notification and campaign metrics from `notifications` and `notification_campaigns`. Failed sync `errorMessage` values are redacted for phone/email/token/secret patterns and truncated to 240 characters. The failed synchronization list is bounded to the latest 25 rows.

Integration entries under `integrationHealth`, `notificationDelivery.pushProvider`, `systemErrors.errorTracking`, `crashFreeSessions`, and `androidAnr` are **configuration presence only** and are not live provider probes. `crashFreeSessions.value` and `androidAnr.value` are always `null` because no provider data is ingested. No background worker, scheduler, or generic job queue exists in this build: `backgroundJobs.status` is always `NOT_CONFIGURED`, and mobile `SyncOperation` rows are reported separately under `syncQueue`.

Response:

```json
{
  "status": "HEALTHY|DEGRADED",
  "generatedAt": "2026-12-19T10:00:00.000Z",
  "degradedComponents": [],
  "windowHours": 24,
  "apiHealth": { "status": "UP", "uptimeSeconds": 3600, "nodeEnv": "production" },
  "apiLatency": { "status": "MEASURED|NO_SAMPLES_IN_WINDOW|UNAVAILABLE", "sampleCount": 0, "avgMs": null, "p95Ms": null },
  "apiErrorRate": { "status": "MEASURED|NO_SAMPLES_IN_WINDOW|UNAVAILABLE", "totalRequests": 0, "serverError5xx": 0, "clientError4xx": 0, "errorRatePct": null },
  "databaseHealth": { "status": "HEALTHY|DEGRADED|DOWN", "pingLatencyMs": 1 },
  "syncQueue": { "appliedTotal": 0, "failedTotal": 0, "conflictTotal": 0, "appliedInWindow": 0, "failedInWindow": 0, "conflictInWindow": 0 },
  "failedSynchronization": [],
  "backupStatus": { "status": "VERIFIED|UNVERIFIED|FAILED|NOT_CONFIGURED|NO_RUNS_RECORDED|UNKNOWN", "provider": "...", "lastBackupAt": null, "verified": false, "verificationReasons": [] },
  "storageUsage": { "attachmentCount": 0, "attachmentBytes": 0, "objectStorageProvider": "CONFIGURED|NOT_CONFIGURED" },
  "notificationDelivery": {
    "status": "MEASURED|NO_DATA_IN_WINDOW|UNAVAILABLE",
    "inApp": { "totalInWindow": 0, "readInWindow": 0, "unreadInWindow": 0, "readRatePct": null },
    "campaigns": { "totalInWindow": 0, "byStatus": {}, "inAppDeliveredTotalInWindow": 0, "pushStatusCounts": {} },
    "pushProvider": { "status": "CONFIGURED|NOT_CONFIGURED", "verification": "CONFIGURATION_ONLY" }
  },
  "backgroundJobs": { "status": "NOT_CONFIGURED", "workerImplemented": false, "queueImplemented": false, "detail": "..." },
  "integrationHealth": {
    "verification": "CONFIGURATION_ONLY",
    "probed": false,
    "providers": {
      "smsOtp": { "status": "CONFIGURED|NOT_CONFIGURED", "requiredEnv": "SMS_OTP_PROVIDER_URL + SMS_OTP_API_KEY" },
      "objectStorage": { "status": "CONFIGURED|NOT_CONFIGURED", "requiredEnv": "OBJECT_STORAGE_BUCKET + OBJECT_STORAGE_REGION" },
      "fcm": { "status": "CONFIGURED|NOT_CONFIGURED", "requiredEnv": "FCM_SERVICE_ACCOUNT_JSON" },
      "sentry": { "status": "CONFIGURED|NOT_CONFIGURED", "requiredEnv": "SENTRY_DSN" },
      "playVitals": { "status": "CONFIGURED|NOT_CONFIGURED", "requiredEnv": "GOOGLE_PLAY_VITALS_CREDENTIALS" },
      "cloudBackup": { "status": "CONFIGURED|NOT_CONFIGURED", "requiredEnv": "CLOUD_BACKUP_BUCKET" }
    }
  },
  "systemErrors": {
    "status": "MEASURED|UNAVAILABLE",
    "serverError5xxInWindow": 0,
    "failedSyncInWindow": 0,
    "conflictSyncInWindow": 0,
    "errorTracking": { "status": "CONFIGURED|NOT_CONFIGURED", "provider": "Sentry", "verification": "CONFIGURATION_ONLY" }
  },
  "crashFreeSessions": { "status": "CONFIGURED|NOT_CONFIGURED", "provider": "Sentry / Crashlytics", "value": null },
  "androidAnr": { "status": "CONFIGURED|NOT_CONFIGURED", "provider": "Google Play Android Vitals", "value": null },
  "requestId": "..."
}
```

`notificationDelivery.inApp` counts notifications created in the window and counts those with `readAt != null`; `readRatePct` is `readInWindow / totalInWindow * 100` rounded to two decimals. Campaign aggregates count campaigns created in the window, grouped by `status` and `pushStatus`, and sum their `inAppDeliveredCount`. Push delivery is not verified against a provider receipt.

### 9.1 Operational health probes

Health probes are mounted under `/api/v1` before the general API rate limiter so orchestrators can reach them independently of API traffic:

| Method and path | Semantics | Response |
|---|---|---|
| `GET /api/v1/health` | Legacy compatibility probe; no database dependency | 200 `{ status: "ok", service, timezone, requestId }` (unchanged mobile/operations contract) |
| `GET /api/v1/health/live` | Process liveness; no database dependency | 200 `{ status: "alive", service, timezone, uptimeSeconds, requestId }` |
| `GET /api/v1/health/ready` | Readiness; probes PostgreSQL with a 2-second timeout | 200 `{ status: "ready", service, timezone, checks: { database: { status: "up", latencyMs } }, requestId }` or 503 `{ status: "not_ready", ..., checks: { database: { status: "down", latencyMs: null } } }` |

## 10. Configuration (`/configuration`)

| Method and path | Permission | Body | Response |
|---|---|---|---|
| `GET /configuration/flags` | `platform.config.read` | - | `{ flags }` sorted by key |
| `PUT /configuration/flags` | `platform.config.manage` + step-up | `{ key, name, description?, enabled, rolloutPercent?, targetEnv?, reason }` | `{ flag }`; audited `FEATURE_FLAG_UPDATED` |
| `GET /configuration/settings` | `platform.config.read` | - | `{ configurations }` sorted by key |
| `PUT /configuration/settings` | `platform.config.manage` + step-up | `{ key, category?, valueJson, description?, minAndroidVersion?, reason }` | `{ configuration }`; audited `APP_CONFIG_UPDATED` |

## 11. Staff and Roles (`/staff`)

| Method and path | Permission | Body | Response |
|---|---|---|---|
| `GET /staff` | `platform.staff.read` | - | `{ staff }` (no hashes, MFA secrets, or recovery codes) |
| `GET /staff/permissions` | `platform.staff.read` | - | `{ permissions: [{ code, module, description }] }` (51 seeded `platform.*` codes) |
| `GET /staff/roles` | `platform.staff.read` | - | `{ roles: [{ code, name, description, requiresMfa, permissions[] }] }` |
| `GET /staff/security-events` | `platform.staff.security_events.read` | Query: `action`, `result`, `adminId` (UUID), `targetType`, `targetId`, `requestId`, `reason`, `from`, `to`, `page`, `pageSize` (1-100) | `{ events, total, page, pageSize }`; `action` must be in the security-event allow-list; `beforeJson`/`afterJson` only with `platform.audit.details.read` |
| `GET /staff/:adminId` | `platform.staff.read` | - | `{ adminAccount: StaffAccountDetailDto }`; safe fields plus role permissions and `activeSessionCount`; no credential fields; `422` non-UUID, `404` missing |
| `POST /staff` | `platform.staff.manage` + step-up | `{ email, displayName, password (>=12), roleCode, reason }` | 201 `{ adminAccount }`; only SUPER_ADMIN may create SUPER_ADMIN; actor permission ceiling enforced; audit in same transaction |
| `PATCH /staff/roles/:roleCode/permissions` | `platform.staff.roles.manage` + step-up | `{ permissionCodes[], reason }` | `{ role }`; replaces role permissions; unknown codes `422`; actor ceiling; cannot edit own role; `SUPER_ADMIN` role protected; revokes sessions for role members; audit in same transaction |
| `PATCH /staff/:adminId/role` | `platform.staff.roles.manage` + step-up | `{ roleCode, reason }` | `{ adminAccount }`; self-role change blocked (`SELF_PRIVILEGE_CHANGE_FORBIDDEN`); ceiling/SUPER_ADMIN guards; last active `SUPER_ADMIN` protected (`409 LAST_SUPER_ADMIN_PROTECTED`); revokes target sessions; audit in same transaction |
| `PATCH /staff/:adminId/status` | `platform.staff.manage` + step-up | `{ status: ACTIVE\|SUSPENDED, reason }` | `{ adminAccount }`; self-suspension blocked (`SELF_SUSPENSION_FORBIDDEN`); SUPER_ADMIN and last active `SUPER_ADMIN` protection; suspension revokes sessions; restoration clears lockout/failed-login state; audit in same transaction |

Staff list/detail projections never expose `passwordHash`, MFA secrets, or recovery-code hashes. Governance errors: `403 ADMIN_ROLE_PRIVILEGE_CEILING`, `403 SUPER_ADMIN_PROTECTED`, `403 SUPER_ADMIN_ROLE_PROTECTED`, `403 SELF_PRIVILEGE_CHANGE_FORBIDDEN`, `403 SELF_SUSPENSION_FORBIDDEN`, `409 LAST_SUPER_ADMIN_PROTECTED`, `500 AUDIT_WRITE_FAILED` (business mutation rolled back).

## 12. Audit Logs (`/audit-logs`)

- `GET /audit-logs` requires `platform.audit.read`; returns `{ logs, total, page, pageSize }` ordered `createdAt DESC, id DESC`.
- Query filters: `action` (contains, case-insensitive), `targetType` (exact), `targetId` (exact), `adminId` (UUID), `requestId` (exact), `reason` (contains, case-insensitive), `result` (`SUCCESS|DENIED|FAILURE`), `from`/`to` (ISO-8601 datetime range, `from <= to` enforced), `page` (default 1), `pageSize` (1-100, default 25).
- `AdminAuditLogDto`: `{ id, adminId, action, targetType, targetId, reason, requestId, ipHash, result, createdAt, admin: { id, displayName, role: { code } } | null }`.
- `beforeJson` and `afterJson` are included only when the caller also has `platform.audit.details.read`.
- `reason` and `beforeJson`/`afterJson` are redacted at write time and again at read time (sensitive keys -> `[REDACTED]`, phone fields masked, e-mail/token/secret/phone text patterns redacted, reason bounded to 500 chars). `ipHash` is a 32-char HMAC; raw IPs are never stored.
- High-risk mutations write their audit row in the same transaction; audit persistence failure returns `500 AUDIT_WRITE_FAILED` and rolls the mutation back.
- No update/delete endpoints exist; DB triggers reject mutation at the engine level.
- **Limitation:** DB triggers prevent ordinary `UPDATE`/`DELETE`, but this is not WORM storage and there is no hash chain, signed checkpoint, or external immutable sink. See `AB-10_STAFF_GOVERNANCE_AND_AUDIT_REPORT.md` section 7.

## 13. Backup (`/backup`)

| Method and path | Permission | Response |
|---|---|---|
| `GET /backup/status` | `platform.backup.read` | `{ cloudBackupProvider: { status, requiredEnv }, backupExecution: { implemented: false, verifiedStatusRequiresEvidence: true, evidenceRequirements[], recordOnlyNote }, totalRecordedRuns, latestBackup, latestBackupVerification, latestVerifiedBackup }` |
| `GET /backup/history` | `platform.backup.read` | `{ history }` (latest 50, with `initiatedByAdmin: { id, displayName }`; each record includes computed `status`, `recordedStatus`, `verified`, `verificationReasons`) |
| `POST /backup/trigger` | `platform.backup.manage` + step-up | 200 `{ status, verified: false, verificationReasons, backupRecord, requestId }`; creates a `RECORD_ONLY` audit record and never claims a cloud backup succeeded |

**Backup evidence rules.** The database enum records `VERIFIED | FAILED | NOT_CONFIGURED`, but API responses never trust a recorded `VERIFIED` status on its own. `evaluateBackupEvidence` reports computed `VERIFIED` only when all of the following are present: recorded status `VERIFIED`, a non-placeholder provider (not empty, `NONE`, `UNIMPLEMENTED`, or `RECORD_ONLY`), `sizeBytes > 0`, a 64-character hexadecimal `checksumSha256`, and `completedAt`. Otherwise a recorded `VERIFIED` row is reported as `UNVERIFIED` with `verificationReasons`; `FAILED` and `NOT_CONFIGURED` pass through with `verified: false`. Monitoring reports `UNKNOWN` when the backup query itself fails or the database is unavailable.

**Record-only trigger.** No cloud backup executor is implemented in this build. `POST /backup/trigger` creates a `BackupRecord` with `backupType: "RECORD_ONLY"`, provider `UNIMPLEMENTED` when `CLOUD_BACKUP_BUCKET` is configured and `NONE` otherwise, recorded status `FAILED` when configured and `NOT_CONFIGURED` otherwise, `sizeBytes: null`, `checksumSha256: null`, and `verified: false`. It writes `ADMIN_BACKUP_TRIGGERED` to the audit log in the same request. The controller would return 201 only if a trigger result were `VERIFIED`, which this implementation cannot produce. Provider configuration alone is not evidence of a backup.

`latestVerifiedBackup` is the newest record among the 10 most recent recorded `VERIFIED` candidates that passes the evidence rules; it is `null` when no candidate qualifies. `GET /dashboard/system-health` applies the same computed backup status.

## 14. Billing Permission Integration Note

The catalog seeds six AB-07 billing mutation permissions: `platform.plans.manage`, `platform.billing.invoice.manage`, `platform.billing.payment.record`, `platform.billing.reconcile`, `platform.billing.refund.request`, and `platform.billing.refund.approve`. They are granted to `FINANCE_ADMIN` and `SUPER_ADMIN`; `OPERATIONS_ADMIN`, `SUPPORT_AGENT`, and `CONTENT_MANAGER` have no billing access. AB-07 registers `/api/v1/admin/billing/*` with `requireAdminPermission`, `requireRecentAdminStepUp()` on every mutation, and requester/approver separation for refunds.

## 15. Billing (`/billing`)

Base path: `/api/v1/admin/billing`. All billing money values are exact 2-decimal strings; timestamps are ISO-8601 UTC. Every mutation accepts optional `Idempotency-Key` and requires recent step-up.

### 15.1 Plans and pricing history

| Method and path | Permission | Body / query | Response |
|---|---|---|---|
| `GET /plans` | `platform.billing.read` | `includeInactive=true|false` (default false) | `{ plans, requestId }` |
| `POST /plans` | `platform.plans.manage` + step-up | `{ code, name, description?, isActive?, entitlements?, reason }` | 201 `{ plan, requestId }` |
| `PATCH /plans/:code` | `platform.plans.manage` + step-up | `{ name?, description?, isActive?, entitlements?, reason }` | 200 `{ plan, requestId }` |
| `POST /plans/:code/prices` | `platform.plans.manage` + step-up | `{ currency, amount, billingInterval?, effectiveFrom, reason }` | 201 `{ price, requestId }` |

Plan codes are `FREE`, `TRIAL`, `STANDARD`, `PRO`, and `TEAM`. Prices are unique by `(planId, currency, billingInterval, effectiveFrom)` and are effective-dated.

### 15.2 Invoices and billing periods

| Method and path | Permission | Body / query | Response |
|---|---|---|---|
| `POST /invoices` | `platform.billing.invoice.manage` + step-up | `{ farmId, periodStart, periodEnd, dueAt, amount?, currency?, reason }` | 201 `{ invoice, requestId }` |
| `GET /invoices` | `platform.billing.read` | `farmId?`, `status?`, `page?`, `pageSize?` | `{ invoices, total, page, pageSize, requestId }` |
| `GET /invoices/:invoiceId` | `platform.billing.read` | - | `{ invoice, requestId }` with billing period, farm, subscription, payment attempts, payments, refunds |
| `POST /invoices/:invoiceId/void` | `platform.billing.invoice.manage` + step-up | `{ reason }` | 200 `{ invoice, requestId }` |

`amount` is optional when an applicable plan price exists or the legacy BDT monthly price is non-zero. `currency` defaults to the subscription currency and must match if supplied. Period length is limited to 366 days; overlapping periods for the same subscription are rejected.

### 15.3 Payment attempts and verified payments

| Method and path | Permission | Body / query | Response |
|---|---|---|---|
| `POST /invoices/:invoiceId/payment-attempts` | `platform.billing.payment.record` + step-up | `{ provider, providerReference?, amount?, currency?, reason }` | 201 `{ attempt, requestId }` |
| `PATCH /payment-attempts/:attemptId` | `platform.billing.payment.record` + step-up | `{ status?, providerReference?, failureCode?, failureMessage?, reason }` | 200 `{ attempt, requestId }` |
| `POST /invoices/:invoiceId/payments` | `platform.billing.payment.record` + step-up | `{ paymentAttemptId?, provider, providerTransactionId, providerReference?, amount, currency, evidenceType, evidenceReference, paidAt, reason }` | 201 `{ payment, invoice, requestId }` |
| `GET /payments` | `platform.billing.read` | `farmId?`, `invoiceId?`, `provider?`, `page?`, `pageSize?` | `{ payments, total, page, pageSize, requestId }` |

Payment attempts follow `INITIATED -> PENDING/SUCCEEDED/FAILED/CANCELED` and `PENDING -> SUCCEEDED/FAILED/CANCELED`; terminal attempts cannot change. A payment linked to an attempt must match its provider, currency, and amount. Only a verified `BillingPayment` changes invoice paid totals; a `SUCCEEDED` attempt alone does not.

### 15.4 Refunds

| Method and path | Permission | Body / query | Response |
|---|---|---|---|
| `POST /invoices/:invoiceId/refunds` | `platform.billing.refund.request` + step-up | `{ billingPaymentId, amount, currency?, reason }` | 201 `{ refund, requestId }` |
| `GET /refunds` | `platform.billing.read` | `status?`, `farmId?`, `invoiceId?`, `page?`, `pageSize?` | `{ refunds, total, page, pageSize, requestId }` |
| `GET /refunds/:refundId` | `platform.billing.read` | - | `{ refund, requestId }` |
| `POST /refunds/:refundId/approve` | `platform.billing.refund.approve` + step-up | `{ reviewNote?, reason }` | 200 `{ refund, requestId }` |
| `POST /refunds/:refundId/reject` | `platform.billing.refund.approve` + step-up | `{ reviewNote?, reason }` | 200 `{ refund, requestId }` |
| `POST /refunds/:refundId/execute` | `platform.billing.refund.approve` + step-up | `{ providerRefundReference, reason }` | 200 `{ refund, requestId }` |

The requester cannot review or execute a refund. Execution requires an approved request and a unique provider refund reference. Refunds cannot exceed the payment's refundable balance or the invoice paid amount.

### 15.5 Reconciliation

| Method and path | Permission | Body / query | Response |
|---|---|---|---|
| `POST /reconciliation/events` | `platform.billing.reconcile` + step-up | `{ provider, providerTransactionId, eventType, providerReference?, invoiceNumber?, amount, currency, occurredAt, evidenceReference, payload, reason }` | 201 new or 200 replay `{ event, replayed, requestId }` |
| `GET /reconciliation/events` | `platform.billing.read` | `status?`, `provider?`, `page?`, `pageSize?` | `{ events, total, page, pageSize, requestId }` |
| `GET /reconciliation/events/:eventId` | `platform.billing.read` | - | `{ event, requestId }` |
| `POST /reconciliation/events/:eventId/match` | `platform.billing.reconcile` + step-up | `{ decision: MATCH|MISMATCH|IGNORE, matchedPaymentId? | matchedRefundId? | matchedAttemptId?, resolutionNote, reason }` | 200 `{ event, requestId }` |

Provider event identity is `(provider, providerTransactionId, eventType)`. Same identity and canonical payload hash returns a replay; different payload content returns `PROVIDER_EVENT_CONFLICT`. Reconciliation never creates payments or refunds. `MATCH` requires exactly one existing payment, refund, or attempt target and verifies provider, reference/transaction, currency, amount, and invoice/reference consistency.

### 15.6 Billing errors

Domain errors use the standard envelope and include: `PLAN_ALREADY_EXISTS`, `PLAN_PRICE_EXISTS`, `CURRENCY_MISMATCH`, `BILLING_PERIOD_ALREADY_INVOICED`, `BILLING_PERIOD_VOID`, `BILLING_PERIOD_OVERLAP`, `INVOICE_VOID`, `INVOICE_FULLY_PAID`, `INVOICE_HAS_PAYMENTS`, `INVOICE_ALREADY_VOID`, `PAYMENT_ATTEMPT_TERMINAL`, `INVALID_PAYMENT_ATTEMPT_TRANSITION`, `PAYMENT_ATTEMPT_PROVIDER_MISMATCH`, `PAYMENT_ATTEMPT_ALREADY_PAID`, `DUPLICATE_PROVIDER_TRANSACTION`, `REFUND_NOT_PENDING`, `REFUND_SELF_REVIEW`, `REFUND_NOT_APPROVED`, `REFUND_SELF_EXECUTION`, `REFUND_EXCEEDS_PAID_AMOUNT`, `DUPLICATE_PROVIDER_REFUND_REFERENCE`, `PROVIDER_EVENT_CONFLICT`, `PROVIDER_EVENT_TERMINAL`, `PROVIDER_EVENT_MISMATCH`, `STEP_UP_REQUIRED`, and `FORBIDDEN`.

## 16. AB-09 Support Operations and Monitoring Changes

AB-09 hardens support operations and operational monitoring without changing existing mobile API contracts:

- Support tickets use collision-safe `TCK-YYYYMMDD-XXXXXXXX` numbers with retry on unique conflict; assignment and farm/user consistency are validated; invalid status transitions return 409 `SUPPORT_TICKET_INVALID_TRANSITION`; terminal tickets reject replies with 409 `SUPPORT_TICKET_NOT_ACTIVE`; moving a ticket to `RESOLVED` or `CLOSED` revokes ticket-bound `PENDING`/`APPROVED` support grants in the same transaction.
- Support farm inspection remains reason-gated and requires an approved, unexpired, unrevoked ticket-bound grant for an active ticket on the same farm; cross-farm and stale-grant access is denied and audited.
- Monitoring distinguishes healthy, degraded, and database-unavailable states; marks unavailable sections explicitly; uses database-side aggregation and bounded windows; reports background jobs as `NOT_CONFIGURED`; treats integration health as configuration-only; and never fabricates queue or provider signals.
- Backup status requires verifiable evidence before reporting `VERIFIED`; the trigger is explicitly record-only and never reports a cloud backup as completed.
- Health probes add liveness and database-backed readiness semantics while preserving `GET /api/v1/health` unchanged.

## 17. AB-10 Staff Governance and Audit Changes

AB-10 hardens staff governance and audit logging without changing existing mobile API contracts:

- `/staff` adds staff detail, permission catalog, role-permission governance, and the security-event feed; all mutations require recent step-up and enforce actor ceilings, self-change denial, `SUPER_ADMIN` protection, last-active-`SUPER_ADMIN` protection, and transactional session revocation.
- `platform.staff.security_events.read` is the 51st seeded permission; only `SUPER_ADMIN` holds it by default.
- Staff, role-permission, configuration, backup-trigger, content, and support-grant mutations write audit rows in the same database transaction; audit failure returns `500 AUDIT_WRITE_FAILED` and rolls the mutation back.
- Audit payloads and reasons are redacted at write time and read time; audit search adds `targetId`, `adminId`, `requestId`, `reason`, `from`, and `to` filters with `from <= to` validation.
- DB triggers block `UPDATE`/`DELETE` on audit tables, but this is not WORM or hash-chained tamper evidence; see `AB-10_STAFF_GOVERNANCE_AND_AUDIT_REPORT.md` section 7.
