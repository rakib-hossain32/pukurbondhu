# PukurBondhu Admin Console - AB-08 Content Governance and Notification Platform

**Phase:** AB-08 (Content Governance and Notification Platform)  
**Date:** 2026-12-19  
**Scope:** `/api/v1/admin/content/*`, species/announcement lifecycle, immutable content revisions, campaign audience preview, idempotent dispatch, notification delivery ledger, push retry/dead-letter policy, FCM provider boundary  
**Status:** Implemented and verified for content governance and in-app campaign delivery. Push delivery is **NOT production-ready** and remains `NOT_CONFIGURED`. AB-09 was not started.

## 1. Executive Summary

AB-08 replaces the legacy content upsert/broadcast behavior with an auditable content-governance and campaign-delivery module inside the existing Express + TypeScript + Prisma modular monolith.

Key outcomes:

- Species and announcements have an explicit lifecycle (`DRAFT`, `IN_REVIEW`, `APPROVED`, `REJECTED`, `PUBLISHED`, `ARCHIVED`), optimistic `version` increments, and immutable per-version snapshots.
- Every content mutation writes an immutable `content_revisions` row and a transactional `admin_audit_logs` row in the same database transaction.
- Campaign audiences are calculated from persisted criteria, are previewable with a deterministic SHA-256 audience hash, and can be dispatched with an expected-hash guard and optional `Idempotency-Key`.
- Campaign dispatch is atomically claimed from `DRAFT`/`SCHEDULED`; a repeat dispatch returns `409 CONFLICT` instead of duplicating notifications.
- In-app notifications are recorded as `DELIVERED` only when the corresponding notification rows and delivery-ledger rows are persisted in the dispatch transaction. Push deliveries use a separate durable ledger and are never marked `SENT` merely because FCM environment variables exist.
- Campaign audience calculation has no silent 500-recipient cap. The regression suite verifies a 501-recipient campaign with 501 in-app notifications and 1,002 delivery-ledger rows (in-app + push per recipient).
- Retryable provider failures use bounded exponential backoff and dead-lettering. Provider exception text is redacted before persistence.
- Delivery listing redacts raw `userId` unless the caller also holds `platform.users.read`; a one-way `recipientRef` is returned for all callers.
- The FCM provider boundary still returns `NOT_CONFIGURED` because no verified FCM send client or device-token registry exists in this build. No real or simulated push is sent.
- No background worker or scheduler is deployed. The delivery ledger and processor service are ready for a future approved worker, but push delivery is not production-ready.

## 2. Existing vs Implemented Behavior

| Area | Existing behavior | AB-08 implementation |
|---|---|---|
| Species | Simple upsert by code with `isPublished` flag | Lifecycle state, optimistic version, review/approve/publish/archive operations, immutable revisions, audit, edit restriction |
| Announcements | Create with optional direct publish | Full create/edit/review/approve/reject/publish/archive flow, expiry guard, revisions, audit |
| Campaigns | Create and dispatch; targeting was not fully enforced and dispatch could be repeated | Validated normalized criteria, exact audience preview/hash, explicit-hash guard, atomic claim, idempotent dispatch, no 500 cap |
| Notifications | Campaign dispatch created in-app notifications only; push status was a campaign flag | Per-recipient `notification_deliveries` ledger with channel/status/provider metadata and retry/dead-letter fields |
| Push | Presence of FCM env could imply configuration | `FcmPushProvider` always returns `NOT_CONFIGURED` until a verified send integration exists; campaigns remain `PARTIAL_NOT_CONFIGURED` for push |
| Content history | No immutable version history | `content_revisions` snapshots protected by a PostgreSQL trigger blocking UPDATE/DELETE |
| Permissions | Existing `platform.content.read`, `platform.content.manage`, `platform.notifications.send` | Granular permission checks, recent step-up on every mutation, denial for unauthorized roles, field privacy for delivery recipients |

## 3. Content Lifecycle

### 3.1 State machine

```mermaid
stateDiagram-v2
  [*] --> DRAFT: create draft
  [*] --> PUBLISHED: legacy create with isPublished=true
  DRAFT --> IN_REVIEW: submit review
  REJECTED --> IN_REVIEW: revise and resubmit
  IN_REVIEW --> APPROVED: approve
  IN_REVIEW --> REJECTED: reject with note
  APPROVED --> PUBLISHED: publish
  PUBLISHED --> ARCHIVED: archive with reason
  ARCHIVED --> [*]
```

The direct `isPublished=true` edge exists only at creation time and preserves the legacy species/announcement API behavior. It still requires `platform.content.manage`, recent step-up, a revision snapshot, and an audit row. Editing a published or archived item is rejected.

### 3.2 Lifecycle rules

| Rule | Enforcement |
|---|---|
| Editable states | Only `DRAFT` and `REJECTED`; `updateSpecies` and `updateAnnouncement` reject other states with `409 CONFLICT` |
| Submit review | `DRAFT` or `REJECTED` -> `IN_REVIEW`; optional `note` (3-500 chars) |
| Review | `IN_REVIEW` -> `APPROVED` or `REJECTED`; a rejection note is mandatory |
| Publish | `APPROVED` -> `PUBLISHED`; announcement expiresAt must be in the future and not already expired |
| Archive | `PUBLISHED` -> `ARCHIVED`; `reason` is mandatory (3-400 chars); clears `isPublished` |
| Versioning | Every mutation increments `version` with an optimistic `updateMany` guard; concurrent stale updates return 409 |
| Revision history | Every mutation inserts an immutable `content_revisions` snapshot in the same transaction |
| Audit | Every mutation inserts `SPECIES_CATALOG_UPSERTED`, `SPECIES_UPDATED`, `ANNOUNCEMENT_CREATED`, `ANNOUNCEMENT_UPDATED`, `CONTENT_EDITED`, `CONTENT_SUBMITTED_FOR_REVIEW`, `CONTENT_APPROVED`, `CONTENT_REJECTED`, `CONTENT_PUBLISHED`, or `CONTENT_ARCHIVED` in the same transaction |
| Reference range | Species `referencePhMin <= referencePhMax` is checked in validation and service logic; null ranges are allowed on update |
| Revision immutability | PostgreSQL trigger `trg_content_revisions_immutable` rejects UPDATE and DELETE |

### 3.3 Revision history API

`GET /content/species/:speciesId/revisions` and `GET /content/announcements/:announcementId/revisions` return newest-first snapshots with `contentType`, `contentId`, `version`, `action`, `fromState`, `toState`, `snapshot`, `changeNote`, `changedByAdminId`, and `createdAt`. The query limit is bounded to 100 rows (default 50). The content entity must exist; otherwise the API returns 404.

## 4. Campaign Workflow and Notification Delivery

### 4.1 End-to-end flow

```mermaid
flowchart TD
  A[Create campaign with validated criteria] --> B[Audience preview]
  B --> C[Persist criteria, count, SHA-256 audience hash, timestamp + audit]
  C --> D[Dispatch with optional expectedAudienceHash and Idempotency-Key]
  D --> E{Atomic claim from DRAFT/SCHEDULED}
  E -- already dispatched --> F[409 CONFLICT]
  E -- claimed --> G[Recompute exact audience in transaction]
  G --> H{Preview hash and expected hash match?}
  H -- no --> I[409 CONFLICT and rollback]
  H -- yes --> J[Create in-app notifications, IN_APP DELIVERED rows, PUSH rows, audit in one transaction]
  J --> K{Verified push provider available?}
  K -- no --> L[Campaign PARTIAL_NOT_CONFIGURED; PUSH rows NOT_CONFIGURED]
  K -- yes --> M[Campaign PROCESSING; worker/processor claims PUSH rows]
  M --> N{Provider outcome}
  N -- DELIVERED --> O[DELIVERED; campaign aggregate refreshed in transaction]
  N -- retryable --> P[RETRY_PENDING with backoff, or DEAD_LETTER at max attempts]
  N -- permanent --> Q[FAILED]
  P --> M
```

### 4.2 Audience selection semantics

- Criteria are normalized: `targetRole` defaults to `ALL` and is uppercased; `targetPlan` is uppercased; `targetDistrict` is trimmed and matched case-insensitively.
- Known roles are `ALL`, `OWNER`, `MANAGER`, `WORKER`, and `ACCOUNTANT`; known plans are `FREE`, `TRIAL`, `STANDARD`, `PRO`, and `TEAM`. Criteria strings are length-validated. An unknown role or plan matches no user and produces a zero-recipient audience; it never widens to `ALL` or sends to unintended recipients.
- Only `User.status = ACTIVE` is eligible.
- When a district or plan filter is present, the user must own an `ACTIVE` farm or hold an `ACTIVE`, accepted farm membership on an `ACTIVE` farm matching all supplied filters.
- Plan filters require a subscription with status `ACTIVE` or `TRIALING` and the exact requested plan.
- The audience is deduplicated by user ID and ordered deterministically. The version-1 audience hash is SHA-256 over normalized criteria and sorted user IDs.
- Preview returns recipient count and role breakdown only; it does not return user IDs.
- There is no 500-user cap and no silent truncation. The 501-user regression test verifies complete dispatch.

### 4.3 Dispatch and idempotency

- Dispatch is allowed only from `DRAFT` or `SCHEDULED` with `sentAt = null`. The transition is claimed with a conditional `updateMany`; a second dispatcher receives `409 CONFLICT`.
- If the campaign has a stored preview hash, dispatch recomputes the audience and rejects a changed audience with 409. A client-provided `expectedAudienceHash` must also match.
- When `Idempotency-Key` is supplied, the same key and payload replay the stored response (`replayed: true`); the same key with a different payload returns 409.
- In-app notifications and both channel ledger rows are created in the same transaction as the campaign claim and audit row. A failure rolls the whole dispatch back.
- `SENT` means all recorded deliveries succeeded, or there were zero recipients (`pushStatus=NOT_APPLICABLE`). It is never derived from environment-variable presence.
- If FCM is unavailable, in-app notifications are delivered and the campaign status is `PARTIAL_NOT_CONFIGURED` with `pushStatus=NOT_CONFIGURED`.

### 4.4 Delivery ledger and retry safety

| Delivery status | Meaning |
|---|---|
| `PENDING` | Push delivery is due for the worker/processor |
| `PROCESSING` | A processor claimed the delivery and is awaiting a provider outcome |
| `DELIVERED` | Notification persisted in-app or provider returned a delivery outcome |
| `RETRY_PENDING` | Retryable failure; `nextAttemptAt` is set by backoff policy |
| `FAILED` | Permanent provider rejection or invalid/unavailable recipient |
| `DEAD_LETTER` | Retryable failure exhausted `maxAttempts` |
| `NOT_CONFIGURED` | No verified provider integration is available; no delivery was attempted |

Retry policy:

- Default maximum attempts: 5.
- Backoff: `60s * 2^(attemptCount - 1)`, capped at 3600 seconds.
- A provider `retryAfterSeconds` value is honored, clamped to 1-3600 seconds.
- A provider exception is treated as retryable and its message is redacted before persistence.
- The processor claim is atomic (`PENDING`/`RETRY_PENDING` -> `PROCESSING`) and increments `attemptCount`.
- Delivery completion and campaign aggregate refresh now run in one database transaction.
- `POST /content/campaigns/:campaignId/retry-push` requeues failed/dead-letter/not-configured push rows only when the provider reports `AVAILABLE`; with the current FCM boundary it returns 409.

## 5. Provider Integration Documentation

### 5.1 Current FCM boundary

`FcmPushProvider` is the only production provider implementation and exposes:

- `getAvailability()`: validates whether `FCM_SERVICE_ACCOUNT_JSON` is present and contains `project_id`, `client_email`, and `private_key`. Even when those fields exist, it returns `status: "NOT_CONFIGURED"` with the reason that no verified send client or device-token registry is available.
- `send()`: performs no network call and returns `outcome: "NOT_CONFIGURED"`, `providerErrorCode: "PUSH_PROVIDER_NOT_CONFIGURED"`, and no `providerMessageId`.

No push payload is sent, queued to a live provider, or simulated as delivered. The test-only `FakePushProvider` double in `tests/16` exercises retry/dead-letter/aggregate logic without contacting FCM or claiming a real provider receipt.

### 5.2 Production activation requirements

Before enabling real push delivery, an approved implementation must provide:

1. An approved device-token registry with token ownership, rotation, invalidation, and deletion semantics.
2. A verified FCM HTTP v1 send client using a secret-managed service account; secrets must not be committed or logged.
3. An operational worker or scheduler that claims due deliveries, applies bounded retries, records provider responses, and surfaces dead-letter metrics/alerts.
4. Provider receipt/error mapping, rate-limit handling, and idempotency expectations for duplicate sends.
5. Secret rotation and incident-response procedures, plus negative security tests for credential exposure and token misuse.

Until then, `FCM_SERVICE_ACCOUNT_JSON` is only a configuration-presence signal. It is not proof of a usable push integration, and push delivery must not be called production-ready.

## 6. API Contracts

Base path: `/api/v1/admin/content`. All routes require an admin access token. All mutations require recent step-up within 10 minutes (`403 STEP_UP_REQUIRED` when stale). Responses include `requestId`. The canonical detailed contract is also maintained in `ADMIN_API_CONTRACT.md` section 7.

| Method and path | Permission | Step-up | Purpose |
|---|---|---|---|
| `GET /species` | `platform.content.read` | No | List species with lifecycle/version fields |
| `POST /species` | `platform.content.manage` | Yes | Create or update editable species by code |
| `PATCH /species/:speciesId` | `platform.content.manage` | Yes | Edit draft/rejected species with optional optimistic version |
| `POST /species/:speciesId/submit-review` | `platform.content.manage` | Yes | Submit species for review |
| `POST /species/:speciesId/review` | `platform.content.manage` | Yes | Approve or reject species content |
| `POST /species/:speciesId/publish` | `platform.content.manage` | Yes | Publish approved species |
| `POST /species/:speciesId/archive` | `platform.content.manage` | Yes | Archive published species with reason |
| `GET /species/:speciesId/revisions` | `platform.content.read` | No | Read immutable species version history |
| `GET /announcements` | `platform.content.read` | No | List latest 50 announcements |
| `POST /announcements` | `platform.content.manage` | Yes | Create draft announcement (or legacy direct publish) |
| `PATCH /announcements/:announcementId` | `platform.content.manage` | Yes | Edit draft/rejected announcement |
| `POST /announcements/:announcementId/submit-review` | `platform.content.manage` | Yes | Submit announcement for review |
| `POST /announcements/:announcementId/review` | `platform.content.manage` | Yes | Approve or reject announcement |
| `POST /announcements/:announcementId/publish` | `platform.content.manage` | Yes | Publish approved, unexpired announcement |
| `POST /announcements/:announcementId/archive` | `platform.content.manage` | Yes | Archive published announcement with reason |
| `GET /announcements/:announcementId/revisions` | `platform.content.read` | No | Read immutable announcement version history |
| `GET /campaigns` | `platform.content.read` | No | List latest 50 campaigns with audience/push state |
| `GET /campaigns/:campaignId` | `platform.content.read` | No | Campaign detail, delivery summary, provider status |
| `POST /campaigns` | `platform.content.manage` | Yes | Create draft campaign with validated criteria |
| `POST /campaigns/:campaignId/audience-preview` | `platform.content.manage` | Yes | Persist audience count/hash/timestamp and audit |
| `POST /campaigns/:campaignId/dispatch` | `platform.notifications.send` | Yes | Guarded, idempotent campaign dispatch |
| `GET /campaigns/:campaignId/deliveries` | `platform.content.read` | No | Paginated delivery ledger with recipient privacy filtering |
| `POST /campaigns/:campaignId/retry-push` | `platform.notifications.send` | Yes | Requeue failed push rows when a verified provider exists |

Selected request/response contracts:

- `POST /campaigns` accepts `{ titleBn, titleEn, bodyBn, bodyEn, targetRole?, targetDistrict?, targetPlan? }`. Criteria are trimmed, length-validated, and normalized; an unknown role/plan produces a zero-recipient audience. The response is `201 { campaign, requestId }`.
- `POST /campaigns/:campaignId/audience-preview` returns `200 { preview: { campaignId, criteria, recipientCount, breakdownByRole, audienceHash, generatedAt, pushProvider }, requestId }`.
- `POST /campaigns/:campaignId/dispatch` accepts optional `{ expectedAudienceHash }` and optional `Idempotency-Key`. Success is `200 { campaign, replayed, requestId }`. Stale preview, hash mismatch, repeated dispatch, and an unavailable provider on retry return `409`.
- `GET /campaigns/:campaignId/deliveries` supports `channel`, `status`, `page`, and `pageSize` (max 100). Each row returns `userId` only when the caller holds `platform.users.read`; otherwise `userId` is `null`. `recipientRef` is a truncated SHA-256 reference, and provider error text is redacted.
- `POST /campaigns`/preview/dispatch/retry writes `CAMPAIGN_CREATED`, `CAMPAIGN_AUDIENCE_PREVIEWED`, `CAMPAIGN_DISPATCHED`, or `CAMPAIGN_PUSH_RETRY_QUEUED` audit rows. Dispatch/preview audit payloads contain counts and hashes, not raw audience user IDs.

Common error behavior:

- `401`: unauthenticated or invalid admin session.
- `403 ADMIN_PERMISSION_DENIED`: missing permission; forged client role/permission claims are ignored.
- `403 STEP_UP_REQUIRED`: mutation without recent MFA step-up.
- `404`: unknown UUID resource.
- `409 CONFLICT`: invalid lifecycle transition, stale version, stale/mismatched audience hash, already-dispatched campaign, or unavailable retry provider.
- `422 VALIDATION_ERROR`: malformed payload, missing rejection/archive reason, invalid pH range, or expired announcement date.

## 7. Authorization, Privacy, and Audit Controls

### 7.1 Role coverage

| Role | Content read | Content manage | Notification send | Result |
|---|---|---|---|---|
| `SUPER_ADMIN` | Yes | Yes | Yes | Full authorized platform content administration |
| `CONTENT_MANAGER` | Yes | Yes | Yes | Intended content/campaign operator |
| `OPERATIONS_ADMIN` | No | No | No | Denied with 403 |
| `SUPPORT_AGENT` | No | No | No | Denied with 403 |
| `FINANCE_ADMIN` | No | No | No | Denied with 403 |

Permissions are loaded from PostgreSQL role-permission rows on every request. The permission catalog remains at 51 permissions; AB-08 adds no new permission code and does not alter Mobile Farm RBAC.

### 7.2 Privacy controls

- Campaign preview exposes recipient count and role breakdown only; no user list or contact details.
- Delivery rows hide raw `userId` unless the caller holds `platform.users.read`.
- Audit payloads for campaign preview/dispatch contain recipient counts, criteria, statuses, and hashes, not raw recipient IDs.
- Push provider errors are passed through `redactSensitiveText` before persistence; bearer tokens, JWTs, e-mails, phone numbers, and secret assignments are redacted.
- Content revision snapshots contain governed content fields and actor IDs, not authentication secrets or farm financial data.
- No password, token, OTP, recovery code, or provider credential is logged or returned by AB-08 endpoints.

### 7.3 Audit and immutability

- All content and campaign mutations call `writeAdminAuditLog` with the Prisma transaction client; an audit failure rolls back the business mutation.
- `content_revisions` inserts use the same transaction as the content mutation and are protected by a database trigger against UPDATE/DELETE.
- Campaign dispatch writes one audit row per successful dispatch, not one per recipient, keeping audit volume bounded while retaining audience hash/count traceability.
- `CAMPAIGN_PUSH_RETRY_QUEUED` audit rows are created in the requeue transaction.

## 8. Migration and Deployment

### 8.1 Migration summary

Migration: `backend/prisma/migrations/0009_ab08_content_governance_notifications/migration.sql`.

It is additive and backfills lifecycle state:

1. Adds lifecycle/content/notification enums and extends `CampaignStatus` with `PROCESSING` and `PARTIAL_FAILED`.
2. Adds `lifecycleState` and `version` to `species` and `announcements`, backfills from legacy `isPublished`/`status`, and adds positive-version CHECK constraints and indexes.
3. Adds audience and push-audit columns to `notification_campaigns` with a non-negative audience-count CHECK and audience-hash index.
4. Creates immutable `content_revisions` with unique version constraint, indexes, admin FK, and mutation-blocking trigger.
5. Creates `notification_deliveries` with unique per-campaign/user/channel constraint, attempt-bounds CHECK, lookup indexes, and cascade/set-null FKs.

### 8.2 Deployment sequence

```powershell
cd backend
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
npm run db:seed
npm run typecheck
npm run lint
npm run build
npm run test
```

Operational order:

1. Take a verified backup and confirm restore capability.
2. Apply migration `0009_ab08_content_governance_notifications` using the standard forward-only migration process.
3. Deploy the backend build after migration succeeds.
4. Run `npm run db:seed` to seed RBAC and default species; seeded species are `PUBLISHED`. No new secrets or environment variables are required.
5. Verify `tests/01-database-and-immutability.test.ts` and `tests/16-ab08-content-governance-notifications.test.ts` in the deployment verification environment.
6. Do not enable a push worker yet: no verified provider integration exists.

Rollback is by restoring the pre-deployment backup or shipping a reviewed forward migration. Do not manually delete `content_revisions` or delivery evidence.

## 9. Security and Integration Test Results

### 9.1 Commands run

| Command | Result |
|---|---|
| `npm run prisma:validate` | PASS |
| `npm run prisma:generate` | PASS |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm run build` | PASS |
| `npx vitest run tests/06-architecture-boundaries.test.ts` | PASS (8/8) |
| `npx vitest run tests/16-ab08-content-governance-notifications.test.ts` | PASS (8/8) |
| `npm run test` | PASS (26 files, 113 tests) |
| `node --import tsx tests/manual/phase12d-run-audit.ts auth --strict` | PASS (15/15) |
| `node --import tsx tests/manual/phase12d-run-audit.ts api --strict` | PASS (25/25) |
| `node --import tsx tests/manual/phase12d-run-audit.ts rbac --strict` | PASS (172/172) |
| `node --import tsx tests/manual/phase12d-run-audit.ts operations --strict` | PASS (26/26) |

### 9.2 AB-08 test matrix

| Test case | Negative/security coverage | Result |
|---|---|---|
| Retry/backoff/dead-letter/redaction policy | DELIVERED, RETRY_PENDING backoff, capped Retry-After, DEAD_LETTER, FAILED, NOT_CONFIGURED, bearer/JWT/e-mail/phone redaction | PASS |
| Content RBAC, step-up, authority claims | 401 unauthenticated; allowed role reads; denied roles 403; stale step-up 403; forged role/permission claims ignored; mass-assignment fields ignored; SUPER_ADMIN access | PASS |
| Species lifecycle, versioning, revisions, audit | edit, stale version 409, submit review, reject without note 422, reject/resubmit, approve, publish, stale edit 409, archive, publish archived 409, 9 ordered revisions, DB UPDATE/DELETE blocked by trigger, audit actions and token redaction | PASS |
| Announcement lifecycle and expiry | create/edit, concurrent/stale version 409, review approval/rejection, expired announcement publish 409, legacy direct-publish compatibility, immutable revisions and audit | PASS |
| Audience accuracy, preview hash, idempotency, privacy | exact district/plan/role filtering, suspended/inactive/canceled exclusions, stale preview 409 with zero notifications, wrong expected hash 409, preview refresh, idempotent replay, same-key payload conflict 409, repeat dispatch 409, delivery summary, manager `userId` redaction, SUPER_ADMIN user IDs, filters/pagination, invalid filter 422, audit without raw user IDs; existing AB-04 regression verifies unknown role/district/plan yields zero notifications | PASS |
| No silent audience cap | 501 eligible users previewed and dispatched; 501 in-app notifications and 1,002 delivery rows created | PASS |
| FCM honesty with credential-shaped env | provider availability NOT_CONFIGURED, send outcome NOT_CONFIGURED, no provider message ID, campaign PARTIAL_NOT_CONFIGURED (not SENT), push row NOT_CONFIGURED with null deliveredAt, retry 409, processor processes zero rows | PASS |
| Provider delivery, retry, dead-letter, recovery | test-only fake provider proves PENDING queueing without inline send; retryable failures schedule backoff and redact errors; fifth failure dead-letters; campaign aggregate becomes PARTIAL_FAILED/FAILED; delivered result yields SENT/SENT; permanent failure can be requeued and recovered; no failed rows returns 409. No real push is sent. | PASS |

No AB-08 test failed. Existing regression suites are also green.

## 10. Changed Files

### 10.1 Schema, migration, and shared infrastructure

- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/0009_ab08_content_governance_notifications/migration.sql`
- `backend/src/database/seed-rbac.ts`
- `backend/src/common/validation/validate.ts`
- `backend/src/common/security/redact-text.ts`

### 10.2 Admin content module

- `backend/src/modules/admin/content/content.routes.ts`
- `backend/src/modules/admin/content/controllers/content.controller.ts`
- `backend/src/modules/admin/content/validations/content.validation.ts`
- `backend/src/modules/admin/content/dto/content.dto.ts`
- `backend/src/modules/admin/content/mappers/content.mapper.ts`
- `backend/src/modules/admin/content/domain/content-lifecycle.ts`
- `backend/src/modules/admin/content/domain/campaign-audience.ts`
- `backend/src/modules/admin/content/domain/push-delivery-policy.ts`
- `backend/src/modules/admin/content/providers/push-provider.ts`
- `backend/src/modules/admin/content/repositories/content.repository.ts`
- `backend/src/modules/admin/content/services/content.service.ts`
- `backend/src/modules/admin/content/services/content-lifecycle.service.ts`
- `backend/src/modules/admin/content/services/content-campaign.service.ts`

### 10.3 Tests and documentation

- `backend/tests/16-ab08-content-governance-notifications.test.ts` (new)
- `backend/tests/01-database-and-immutability.test.ts` (expects nine migrations)
- `docs/implementation/admin-console/AB-08_CONTENT_GOVERNANCE_REPORT.md` (this report)
- `docs/implementation/admin-console/ADMIN_API_CONTRACT.md`
- `docs/implementation/admin-console/ADMIN_DATABASE_MIGRATIONS.md`
- `docs/implementation/admin-console/ADMIN_BACKEND_IMPLEMENTATION.md`

Unrelated concurrent worktree changes from AB-10 (staff/audit governance) are outside AB-08 and were not reverted.

## 11. Residual Risks and Unresolved Items

1. **Push delivery is not production-ready (blocked).** The FCM provider intentionally returns `NOT_CONFIGURED`. There is no verified FCM HTTP v1 send client, no approved device-token registry, and no real provider delivery receipt.
2. **No background worker or scheduler is deployed.** `processPendingPushDeliveries` is a bounded service entry point only. If a provider becomes available later, an approved worker must invoke it; otherwise campaigns with pending push rows remain `PROCESSING`.
3. **Large-audience dispatch is synchronous.** Correctness and no-cap behavior are verified at 501 users, but very large audiences perform audience loading, notification inserts, and ledger inserts inside one database transaction. A future high-volume design should use chunked durable jobs/outbox processing without silently dropping users.
4. **Crash window around provider processing.** Delivery completion and campaign aggregate update are transactional, but if a worker crashes after claiming a push row and before completing it, the row can remain `PROCESSING`. A production worker needs lease expiry and safe reclaim rules before enabling live push.
5. **Legacy direct-publish path.** `POST /species` and `POST /announcements` retain `isPublished=true` compatibility. It is permission-gated, step-up protected, revisioned, and audited, but it bypasses the review states; product/security policy should decide whether to remove it through a future API change.
6. **Environment flags are not delivery evidence.** `FCM_SERVICE_ACCOUNT_JSON` may appear configured in other monitoring views, but AB-08 delivery status never treats it as a successful provider integration. Monitoring must use delivery-ledger state for delivery claims.
7. **No live provider receipt verification.** In-app `DELIVERED` means the notification row was persisted in the dispatch transaction. Push `DELIVERED` can only occur when a verified provider implementation supplies a delivery result; the current production provider cannot do so.

## 12. AB-09 Readiness Assessment

AB-08 does not start AB-09.

- **Ready for AB-09 consumption:** content/campaign APIs, permission enforcement, audience preview/hash semantics, delivery ledger schema, redacted provider/audit responses, and regression tests are implemented and passing.
- **Not ready for push launch:** live FCM delivery, device-token management, a deployed worker/scheduler, lease recovery, and provider receipt verification remain open.
- **Monitoring guidance for a future AB-09 pass:** report provider availability separately from delivery-ledger status; never infer push delivery from environment variables; report `NOT_CONFIGURED` rows explicitly; keep PII hidden unless the caller has `platform.users.read`.

## 13. Conclusion

AB-08 satisfies the content-governance and notification-platform requirements for auditable content workflows, accurately scoped audiences, duplicate-safe dispatch, honest delivery accounting, retry/dead-letter policy, and privacy-aware delivery inspection. All 113 backend tests and all strict Phase 12D security audits pass after the implementation.

The in-app content and campaign subset is verified. Push delivery is intentionally blocked at `NOT_CONFIGURED` and must not be described as production-ready until a verified provider integration, device-token registry, worker, lease recovery, and secret-rotation operations are approved and implemented.
