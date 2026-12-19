# PukurBondhu Admin Console — API Contract (Phase 12B)

**Base URL:** `http://<host>:4000/api/v1/admin`  
**Auth:** `Authorization: Bearer <adminAccessToken>` on every endpoint except `/auth/login`, `/auth/mfa/enroll` and `/auth/mfa/verify` (which take a challenge token or no token).  
**Request trace:** optional `x-request-id` request header → response always includes `requestId`.

## 1. Common Conventions

- **Success:** JSON payload + `requestId`.
- **Error envelope:** `{ "code": "...", "message": "...", "fieldErrors"?: { "field": "..." }, "requestId": "..." }`.
- **Status codes:** 200 OK, 201 Created, 401 Unauthenticated, 403 Forbidden/Permission denied, 404 Not found, 409 Conflict, 422 Validation error, 429 Rate limited.
- **Pagination format:** `{ <items>, total, page, pageSize, requestId }`.
- **Validation:** body/query schemas via Zod; failures return 422 `VALIDATION_ERROR` with `fieldErrors`.
- **Timestamps:** ISO-8601 UTC strings. **Money:** number BDT (Prisma `Decimal` serialized; MRR rounded to 2 decimals).

## 2. Authentication (`/auth`)

| Method & path | Rate limit | Body | Success response |
|---|---|---|---|
| `POST /auth/login` | 15 / 15 min per IP | `{ email, password (min 8) }` | If MFA required: `{ requiresMfa: true, challengeToken, sessionId, admin, expiresInSeconds: 300 }`; else `{ requiresMfa: false, accessToken, sessionId, admin }` |
| `POST /auth/mfa/enroll` | 15 / 15 min | Bearer challenge token, no body | `{ otpauthUri, secretBase32, recoveryCodes[4] }` |
| `POST /auth/mfa/verify` | 15 / 15 min | Bearer challenge token + `{ code (6–32) }` (TOTP or recovery code) | `{ accessToken, sessionId, admin }` |
| `GET /auth/me` | general | — | `{ admin: { id, email, displayName, roleCode, requiresMfa, mfaVerified, permissions[] } }` |
| `GET /auth/sessions` | general | — | `{ sessions: [{ id, mfaVerified, userAgent, expiresAt, revokedAt, revocationReason, createdAt }] }` |
| `POST /auth/logout` | general | — | `{ success: true }` |
| `DELETE /auth/sessions/:sessionId` | general | — | `{ success: true }` (self or `admin.staff.manage`) |

## 3. Dashboard (`/dashboard`, permission `admin.dashboard.read`)

Shared query params (lenient parsing preserved): `days` (1–365, default 30; invalid → 30), `from` / `to` (ISO dates), `tz` (IANA timezone, default `APP_TIMEZONE` = `Asia/Dhaka`). Response `window = { from, to, days, timezone }`.

| Endpoint | Extra query | Response (in addition to `window`/`requestId`) |
|---|---|---|
| `GET /dashboard/overview` | — | `isEmpty`, `metrics: { registeredUsers, activeFarms, registeredPonds, activeCultureCycles, activeSubscriptions, trialSubscriptions, dailyActiveUsers, monthlyActiveUsers, newRegistrations, failedSyncCount, apiErrorRatePct, apiSampleCount }` |
| `GET /dashboard/user-analytics` | — | `totalActiveUsers`, `isEmpty`, `series: [{ date, registrations, activeSessions }]` (date keys in requested timezone) |
| `GET /dashboard/farm-analytics` | — | `totalActiveFarms`, `totalActivePonds`, `totalActiveCycles`, `isEmpty`, `byDistrict: [{ district, count }]`, `registrationsSeries: [{ date, count }]` |
| `GET /dashboard/subscription-analytics` | none | `totalSubscriptions`, `activeMrrBdt`, `currency: "BDT"`, `isEmpty`, `byPlan`, `byStatus` |
| `GET /dashboard/system-health` | none | `database: { status: "HEALTHY", latencyMs }`, `api: { sampleCount, errorRatePct, avgLatencyMs }`, `sync: { failedCount, conflictCount }`, `backups: { status, lastBackupAt }`, `externalProviders: { crashFreeSessions, androidAnr, cloudBackup }` each `{ status: "CONFIGURED" | "NOT_CONFIGURED" }` |
| `GET /dashboard/recent-activities` | `limit` (1–50, default 10) | `isEmpty`, `activities: AdminAuditLogDto[]` (includes `admin.id/displayName/role.code`; never secrets) |

Empty datasets are represented honestly (`isEmpty: true`, `null` rate/avg metrics, empty arrays) — no fabricated numbers.

## 4. Users (`/users`)

| Method & path | Permission | Input | Response |
|---|---|---|---|
| `GET /users` | `admin.users.read` | Query: `q`, `status` (`ACTIVE|SUSPENDED|DELETION_PENDING|DELETED`), `page` (default 1), `pageSize` (1–50, default 20) | `{ users: [{ id, maskedPhone, displayNameBn, displayNameEn, locale, activeRole, status, lastActiveAt, createdAt, ownedFarmCount, membershipCount }], total, page, pageSize }` |
| `GET /users/deletion-requests` | `admin.users.read` | — | `{ deletionRequests: AdminDeletionRequestDto[] }` (masked phone) |
| `POST /users/deletion-requests/:requestId/decision` | `admin.users.manage` | `{ decision: APPROVED|REJECTED|EXECUTED, reviewNote (5–400) }` | `{ deletionRequest }` — EXECUTED anonymises user PII + revokes sessions |
| `PATCH /users/:userId/status` | `admin.users.manage` | `{ status: ACTIVE|SUSPENDED, reason (5–300) }` | `{ user: { id, maskedPhone, displayNameBn, status } }` — suspension revokes sessions |

## 5. Farms, Subscriptions & Support Access (`/farms`, `/subscriptions`)

| Method & path | Permission | Input | Response |
|---|---|---|---|
| `GET /farms` | `admin.farms.read` | Query: `q`, `district`, `page` (default 1), `pageSize` (1–50, default 20) | `{ farms, total, page, pageSize }` (non-financial metadata + counts) |
| `POST /farms/:farmId/support-access-grants` | `admin.support.manage` | `{ targetAdminId, ticketId?, durationMinutes (15–240, default 60), reason (8–300) }` | 201 `{ grant }` — audited `SUPPORT_ACCESS_GRANTED` |
| `GET /farms/:farmId/support-inspect` | `admin.farms.support_inspect` + active grant + header `x-support-reason` | path `farmId` | `{ redactionPolicy: "FINANCE_AND_OWNER_PII_REDACTED", farm }` (no sales/financial data) |
| `GET /subscriptions` | `admin.subscriptions.read` | — | `{ subscriptions }` |
| `PATCH /subscriptions/:farmId` | `admin.subscriptions.manage` | `{ plan?, status?, endAt? (ISO/null), monthlyPriceBdt? (>=0), reason (5–300) }` | `{ subscription }` — audited `SUBSCRIPTION_UPDATED` |

## 6. Content (`/content`, permission `admin.content.manage`)

| Method & path | Body / action | Response |
|---|---|---|
| `GET /species` | — | `{ species }` |
| `POST /species` | `{ code (2–40, uppercased), nameBn, nameEn, scientificName, category: CARP|CATFISH|TILAPIA|SMALL_INDIGENOUS|OTHER, referencePhMin? (0–14), referencePhMax? (0–14), referenceDoMinMgL? (0–20), advisoryNotesBn? (<=500), advisorySource (3–200), isPublished (default true) }` | 201 `{ species }` (upsert by `code`) |
| `GET /announcements` | — | `{ announcements }` (latest 50) |
| `POST /announcements` | `{ titleBn, titleEn (2–160), bodyBn, bodyEn (4–2000), category (default ADVISORY), audienceRole (default ALL), isPublished (default false) }` | 201 `{ announcement }` (sets `publishAt` when published) |
| `GET /campaigns` | — | `{ campaigns }` (latest 50) |
| `POST /campaigns` | `{ titleBn, titleEn (2–160), bodyBn, bodyEn (4–1000), targetRole (default ALL), targetDistrict?, targetPlan? }` | 201 `{ campaign }` (`pushStatus`: `READY` if FCM configured else `NOT_CONFIGURED`) |
| `POST /campaigns/:campaignId/dispatch` | — | `{ campaign }` — creates in-app notifications for up to 500 ACTIVE users inside a transaction; `status = SENT` only if FCM configured, else `PARTIAL_NOT_CONFIGURED` |

## 7. Support (`/support`, permission `admin.support.manage`)

| Method & path | Input | Response |
|---|---|---|
| `GET /tickets` | Query: `status` (enum), `page` (default 1), `pageSize` (1–100, default 50) | `{ tickets, total, page, pageSize }`; each ticket has `user: { id, displayNameBn, maskedPhone }`, `farm`, `assignedAdmin` |
| `POST /tickets` | `{ userId?, farmId?, subject (4–200), category?, channel?, priority?, initialMessage }` | 201 `{ ticket }` (ticket number `TCK-XXXXXX`, SLA due +4h, initial message created) |
| `GET /tickets/:ticketId` | — | `{ ticket }` including `messages[]` ascending and masked user phone |
| `PATCH /tickets/:ticketId` | `{ assignedAdminId?, priority?, status?, csatScore? (1–5), reason (4–300) }` | `{ ticket }` (RESOLVED/CLOSED sets `resolvedAt`) |
| `POST /tickets/:ticketId/messages` | `{ body (1–2000), isInternalNote (default false) }` | 201 `{ message }`; first non-internal reply sets `firstRepliedAt` and status `IN_PROGRESS`; audited `SUPPORT_TICKET_REPLIED` |

## 8. Monitoring (`/monitoring`, permission `admin.monitoring.read`)

`GET /monitoring/overview?hours=<n>` — `hours` is clamped `1..168`; non-numeric/0 falls back to 24 (legacy behavior preserved). Response:

```json
{
  "windowHours": 24,
  "apiLatency": { "status": "MEASURED|NO_SAMPLES_IN_WINDOW", "sampleCount": 0, "avgMs": null, "p95Ms": null },
  "apiErrorRate": { "status": "MEASURED|NO_SAMPLES_IN_WINDOW", "totalRequests": 0, "serverError5xx": 0, "clientError4xx": 0, "errorRatePct": null },
  "databaseHealth": { "status": "HEALTHY", "pingLatencyMs": 1 },
  "syncQueue": { "appliedTotal": 0, "failedTotal": 0, "conflictTotal": 0 },
  "failedSynchronization": [],
  "backupStatus": { "status": "VERIFIED|FAILED|NOT_CONFIGURED|NO_RUNS_RECORDED", "provider": "...", "lastBackupAt": null },
  "storageUsage": { "attachmentCount": 0, "attachmentBytes": 0, "objectStorageProvider": "CONFIGURED|NOT_CONFIGURED" },
  "crashFreeSessions": { "status": "CONFIGURED|NOT_CONFIGURED", "provider": "Sentry / Crashlytics", "value": null },
  "androidAnr": { "status": "CONFIGURED|NOT_CONFIGURED", "provider": "Google Play Android Vitals", "value": null },
  "requestId": "..."
}
```

## 9. Configuration (`/configuration`, permission `admin.config.manage`)

| Method & path | Body | Response |
|---|---|---|
| `GET /flags` | — | `{ flags }` sorted by key |
| `PUT /flags` | `{ key (2–80), name (2–120), description?, enabled, rolloutPercent (0–100, default 100), targetEnv (default production), reason (4–300) }` | `{ flag }` — upsert by key, audited `FEATURE_FLAG_UPDATED` with before/after |
| `GET /settings` | — | `{ configurations }` sorted by key |
| `PUT /settings` | `{ key (2–80), category (default GENERAL), valueJson (object), description?, minAndroidVersion (default 1.0.0), reason (4–300) }` | `{ configuration }` — upsert by key, audited `APP_CONFIG_UPDATED` |

## 10. Staff & Roles (`/staff`, permission `admin.staff.manage`)

| Method & path | Body | Response |
|---|---|---|
| `GET /staff` | — | `{ staff }` (`id, email, displayName, status, lastLoginAt, createdAt, role { code, name, requiresMfa }, mfa { isEnabled, verifiedAt } | null`; no hashes/secrets) |
| `GET /staff/roles` | — | `{ roles: [{ code, name, description, requiresMfa, permissions[] }] }` |
| `POST /staff` | `{ email, displayName (2–100), password (>=12), roleCode, reason (4–300) }` | 201 `{ adminAccount }`; only a SUPER_ADMIN may create SUPER_ADMIN |
| `PATCH /staff/:adminId/role` | `{ roleCode, reason }` | `{ adminAccount }`; escalation guard + revokes target sessions |
| `PATCH /staff/:adminId/status` | `{ status: ACTIVE|SUSPENDED, reason }` | `{ adminAccount }`; suspending yourself is blocked; suspension revokes sessions |

## 11. Audit Logs (`/audit-logs`, permission `admin.audit.read`)

- `GET /audit-logs?action=&targetType=&result=SUCCESS|DENIED|FAILURE&page=1&pageSize=25` (pageSize max 100) → `{ logs, total, page, pageSize }`.
- `AdminAuditLogDto`: `{ id, adminId, action, targetType, targetId, reason, requestId, ipHash, beforeJson, afterJson, result, createdAt, admin: { id, displayName, role: { code } } | null }`.
- **No update/delete endpoints exist**; DB triggers reject mutation at the engine level.

## 12. Backup (`/backup`)

| Method & path | Permission | Response |
|---|---|---|
| `GET /backup/status` | `admin.backup.read` | `{ cloudBackupProvider: { status, requiredEnv: "CLOUD_BACKUP_BUCKET" }, totalRecordedRuns, latestBackup }` (`sizeBytes` number|null) |
| `GET /backup/history` | `admin.backup.read` | `{ history: [...] }` (latest 50, each with `initiatedByAdmin: { id, displayName }`) |
| `POST /backup/trigger` | `admin.backup.manage` | `201` if provider configured (`VERIFIED`) else `200` with `status: "NOT_CONFIGURED"`; body `{ status, backupRecord }`; audited `ADMIN_BACKUP_TRIGGERED` |
