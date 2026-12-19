# PukurBondhu Admin Console - AB-12 API Contract Inventory

**Phase:** AB-12 (Backend Integration, Contract Testing and Production Readiness)
**Date:** 2026-12-19
**Source:** `backend/docs/openapi.json` generated from mounted Express routes and validated DTOs
**Contract test:** `backend/tests/18-ab12-api-contract-and-openapi.test.ts`
**Status:** Verified against the running application router and the AB-12 integration suite.

## 1. Scope and Counts

This inventory lists every operation mounted by the backend application. It contains **158 operations**:

- **108 Admin operations** under `/api/v1/admin/*`
- **50 Mobile and shared operations** outside `/api/v1/admin/*`

No operation is documented unless it is actually mounted. No mobile API contract was changed in AB-12.

## 2. Domain Breakdown

| Tag | Operations |
|---|---:|
| Admin Audit-logs | 1 |
| Admin Auth | 10 |
| Admin Backup | 3 |
| Admin Billing | 22 |
| Admin Configuration | 4 |
| Admin Content | 23 |
| Admin Dashboard | 6 |
| Admin Farms | 11 |
| Admin Monitoring | 1 |
| Admin Staff | 9 |
| Admin Subscriptions | 4 |
| Admin Support | 5 |
| Admin Users | 9 |
| Health | 3 |
| Mobile Auth | 5 |
| Mobile Farm Operations | 15 |
| Mobile Farms | 18 |
| Mobile Notifications | 2 |
| Mobile Reports | 2 |
| Mobile Species | 1 |
| Mobile Sync | 2 |
| Mobile Users | 2 |
| **Total** | **158** |

## 3. Reading the Inventory

- **Auth:** `Public` means no bearer token; `Admin Bearer` uses `adminBearer`; `Mobile Bearer` uses `mobileBearer`; `MFA Challenge` uses the short-lived `adminMfaChallenge` token issued by admin login and accepted only by MFA enroll/verify.
- **Permission:** static permissions come from `x-permissions`; dynamic permission alternatives come from `x-permissions-dynamic`. A dash means no additional platform permission beyond authentication.
- **Step-up:** `Yes` means the route enforces recent administrator step-up verification. Step-up is required only where the mounted handler enforces it.
- **Idempotency:** `Yes` means the route implements replay protection. The `Idempotency-Key` header is used, or the route resolves `Idempotency-Key` first and then `body.clientMutationId`. A conflicting payload with the same key returns `409`.
- **Pagination:** `Yes` means the route accepts `page` and `pageSize` and returns `total`, `page`, and `pageSize`. There is no `totalPages` response field and no admin `limit` pagination parameter.
- **Success:** first documented 2xx status code.
- **Notes:** route-specific constraints, farm authorization action, additional rate limiters, support-grant requirements, and known response-shape exceptions.

## 4. Operation Inventory

### Admin Audit-logs (1)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/audit-logs` | Admin Bearer | platform.audit.read | No | - | Yes | 200 | - |

### Admin Auth (10)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| POST | `/api/v1/admin/auth/login` | Public | - | No | - | - | 200 | rate: adminAuthRateLimiter |
| POST | `/api/v1/admin/auth/mfa/enroll` | MFA Challenge | - | No | - | - | 200 | rate: adminAuthRateLimiter |
| POST | `/api/v1/admin/auth/mfa/verify` | MFA Challenge | - | No | - | - | 200 | rate: adminAuthRateLimiter |
| GET | `/api/v1/admin/auth/me` | Admin Bearer | - | No | - | - | 200 | - |
| GET | `/api/v1/admin/auth/sessions` | Admin Bearer | - | No | - | - | 200 | - |
| DELETE | `/api/v1/admin/auth/sessions` | Admin Bearer | - | No | - | - | 200 | - |
| POST | `/api/v1/admin/auth/logout` | Admin Bearer | - | No | - | - | 200 | - |
| POST | `/api/v1/admin/auth/step-up` | Admin Bearer | - | No | - | - | 200 | rate: adminAuthRateLimiter |
| POST | `/api/v1/admin/auth/password/change` | Admin Bearer | - | Yes | - | - | 200 | rate: adminAuthRateLimiter |
| DELETE | `/api/v1/admin/auth/sessions/{sessionId}` | Admin Bearer | - | No | - | - | 200 | - |

### Admin Backup (3)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/backup/status` | Admin Bearer | platform.backup.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/backup/history` | Admin Bearer | platform.backup.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/backup/trigger` | Admin Bearer | platform.backup.manage | Yes | - | - | 200 | - |

### Admin Billing (22)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/billing/plans` | Admin Bearer | platform.billing.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/billing/plans` | Admin Bearer | platform.plans.manage | Yes | Yes (Idempotency-Key; 409) | - | 201 | - |
| PATCH | `/api/v1/admin/billing/plans/{code}` | Admin Bearer | platform.plans.manage | Yes | Yes (Idempotency-Key; 409) | - | 200 | - |
| POST | `/api/v1/admin/billing/plans/{code}/prices` | Admin Bearer | platform.plans.manage | Yes | Yes (Idempotency-Key; 409) | - | 201 | - |
| GET | `/api/v1/admin/billing/invoices` | Admin Bearer | platform.billing.read | No | - | Yes | 200 | - |
| POST | `/api/v1/admin/billing/invoices` | Admin Bearer | platform.billing.invoice.manage | Yes | Yes (Idempotency-Key; 409) | - | 201 | - |
| POST | `/api/v1/admin/billing/invoices/{invoiceId}/void` | Admin Bearer | platform.billing.invoice.manage | Yes | Yes (Idempotency-Key; 409) | - | 200 | - |
| POST | `/api/v1/admin/billing/invoices/{invoiceId}/payment-attempts` | Admin Bearer | platform.billing.payment.record | Yes | Yes (Idempotency-Key; 409) | - | 201 | - |
| POST | `/api/v1/admin/billing/invoices/{invoiceId}/payments` | Admin Bearer | platform.billing.payment.record | Yes | Yes (Idempotency-Key; 409) | - | 201 | - |
| POST | `/api/v1/admin/billing/invoices/{invoiceId}/refunds` | Admin Bearer | platform.billing.refund.request | Yes | Yes (Idempotency-Key; 409) | - | 201 | - |
| GET | `/api/v1/admin/billing/invoices/{invoiceId}` | Admin Bearer | platform.billing.read | No | - | - | 200 | - |
| PATCH | `/api/v1/admin/billing/payment-attempts/{attemptId}` | Admin Bearer | platform.billing.payment.record | Yes | Yes (Idempotency-Key; 409) | - | 200 | - |
| GET | `/api/v1/admin/billing/payments` | Admin Bearer | platform.billing.read | No | - | Yes | 200 | - |
| GET | `/api/v1/admin/billing/refunds` | Admin Bearer | platform.billing.read | No | - | Yes | 200 | - |
| POST | `/api/v1/admin/billing/refunds/{refundId}/approve` | Admin Bearer | platform.billing.refund.approve | Yes | Yes (Idempotency-Key; 409) | - | 200 | - |
| POST | `/api/v1/admin/billing/refunds/{refundId}/reject` | Admin Bearer | platform.billing.refund.approve | Yes | Yes (Idempotency-Key; 409) | - | 200 | - |
| POST | `/api/v1/admin/billing/refunds/{refundId}/execute` | Admin Bearer | platform.billing.refund.approve | Yes | Yes (Idempotency-Key; 409) | - | 200 | - |
| GET | `/api/v1/admin/billing/refunds/{refundId}` | Admin Bearer | platform.billing.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/billing/reconciliation/events` | Admin Bearer | platform.billing.read | No | - | Yes | 200 | - |
| POST | `/api/v1/admin/billing/reconciliation/events` | Admin Bearer | platform.billing.reconcile | Yes | Yes (Idempotency-Key; 409) | - | 200 | - |
| POST | `/api/v1/admin/billing/reconciliation/events/{eventId}/match` | Admin Bearer | platform.billing.reconcile | Yes | Yes (Idempotency-Key; 409) | - | 200 | - |
| GET | `/api/v1/admin/billing/reconciliation/events/{eventId}` | Admin Bearer | platform.billing.read | No | - | - | 200 | - |

### Admin Configuration (4)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/configuration/flags` | Admin Bearer | platform.config.read | No | - | - | 200 | - |
| PUT | `/api/v1/admin/configuration/flags` | Admin Bearer | platform.config.manage | Yes | - | - | 200 | - |
| GET | `/api/v1/admin/configuration/settings` | Admin Bearer | platform.config.read | No | - | - | 200 | - |
| PUT | `/api/v1/admin/configuration/settings` | Admin Bearer | platform.config.manage | Yes | - | - | 200 | - |

### Admin Content (23)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/content/species` | Admin Bearer | platform.content.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/content/species` | Admin Bearer | platform.content.manage | Yes | - | - | 201 | - |
| PATCH | `/api/v1/admin/content/species/{speciesId}` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| POST | `/api/v1/admin/content/species/{speciesId}/submit-review` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| POST | `/api/v1/admin/content/species/{speciesId}/review` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| POST | `/api/v1/admin/content/species/{speciesId}/publish` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| POST | `/api/v1/admin/content/species/{speciesId}/archive` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| GET | `/api/v1/admin/content/species/{speciesId}/revisions` | Admin Bearer | platform.content.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/content/announcements` | Admin Bearer | platform.content.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/content/announcements` | Admin Bearer | platform.content.manage | Yes | - | - | 201 | - |
| PATCH | `/api/v1/admin/content/announcements/{announcementId}` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| POST | `/api/v1/admin/content/announcements/{announcementId}/submit-review` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| POST | `/api/v1/admin/content/announcements/{announcementId}/review` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| POST | `/api/v1/admin/content/announcements/{announcementId}/publish` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| POST | `/api/v1/admin/content/announcements/{announcementId}/archive` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| GET | `/api/v1/admin/content/announcements/{announcementId}/revisions` | Admin Bearer | platform.content.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/content/campaigns` | Admin Bearer | platform.content.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/content/campaigns` | Admin Bearer | platform.content.manage | Yes | - | - | 201 | - |
| GET | `/api/v1/admin/content/campaigns/{campaignId}` | Admin Bearer | platform.content.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/content/campaigns/{campaignId}/audience-preview` | Admin Bearer | platform.content.manage | Yes | - | - | 200 | - |
| POST | `/api/v1/admin/content/campaigns/{campaignId}/dispatch` | Admin Bearer | platform.notifications.send | Yes | Yes (Idempotency-Key; 409) | - | 200 | - |
| GET | `/api/v1/admin/content/campaigns/{campaignId}/deliveries` | Admin Bearer | platform.content.read | No | - | Yes | 200 | - |
| POST | `/api/v1/admin/content/campaigns/{campaignId}/retry-push` | Admin Bearer | platform.notifications.send | Yes | - | - | 200 | - |

### Admin Dashboard (6)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/dashboard/overview` | Admin Bearer | platform.dashboard.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/dashboard/user-analytics` | Admin Bearer | platform.users.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/dashboard/farm-analytics` | Admin Bearer | platform.farms.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/dashboard/subscription-analytics` | Admin Bearer | platform.billing.analytics.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/dashboard/system-health` | Admin Bearer | platform.monitoring.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/dashboard/recent-activities` | Admin Bearer | platform.audit.read | No | - | - | 200 | - |

### Admin Farms (11)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/farms` | Admin Bearer | platform.farms.read | No | - | Yes | 200 | - |
| GET | `/api/v1/admin/farms/{farmId}/support-access-grants` | Admin Bearer | platform.support.grant.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/farms/{farmId}/support-access-grants` | Admin Bearer | platform.support.grant.request | Yes | - | - | 201 | - |
| POST | `/api/v1/admin/farms/{farmId}/support-access-grants/{grantId}/approve` | Admin Bearer | platform.support.grant.approve | Yes | - | - | 200 | - |
| POST | `/api/v1/admin/farms/{farmId}/support-access-grants/{grantId}/revoke` | Admin Bearer | platform.support.grant.revoke | Yes | - | - | 200 | - |
| GET | `/api/v1/admin/farms/{farmId}/support-inspect` | Admin Bearer | platform.support.inspect | Yes | - | - | 200 | support grant + x-support-reason |
| GET | `/api/v1/admin/farms/{farmId}/activity` | Admin Bearer | platform.farms.activity.read | No | - | Yes | 200 | - |
| GET | `/api/v1/admin/farms/{farmId}/members` | Admin Bearer | platform.farms.members.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/farms/{farmId}/verification` | Admin Bearer | platform.farms.verify | Yes | - | - | 201 | - |
| PATCH | `/api/v1/admin/farms/{farmId}/status` | Admin Bearer | platform.farms.status.manage | Yes | - | - | 200 | - |
| GET | `/api/v1/admin/farms/{farmId}` | Admin Bearer | platform.farms.detail.read | No | - | - | 200 | - |

### Admin Monitoring (1)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/monitoring/overview` | Admin Bearer | platform.monitoring.read | No | - | - | 200 | - |

### Admin Staff (9)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/staff` | Admin Bearer | platform.staff.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/staff` | Admin Bearer | platform.staff.manage | Yes | - | - | 201 | - |
| GET | `/api/v1/admin/staff/permissions` | Admin Bearer | platform.staff.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/staff/roles` | Admin Bearer | platform.staff.read | No | - | - | 200 | - |
| GET | `/api/v1/admin/staff/security-events` | Admin Bearer | platform.staff.security_events.read | No | - | Yes | 200 | - |
| GET | `/api/v1/admin/staff/{adminId}` | Admin Bearer | platform.staff.read | No | - | - | 200 | - |
| PATCH | `/api/v1/admin/staff/roles/{roleCode}/permissions` | Admin Bearer | platform.staff.roles.manage | Yes | - | - | 200 | - |
| PATCH | `/api/v1/admin/staff/{adminId}/role` | Admin Bearer | platform.staff.roles.manage | Yes | - | - | 200 | - |
| PATCH | `/api/v1/admin/staff/{adminId}/status` | Admin Bearer | platform.staff.manage | Yes | - | - | 200 | - |

### Admin Subscriptions (4)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/subscriptions` | Admin Bearer | platform.subscriptions.read | No | - | Yes | 200 | - |
| GET | `/api/v1/admin/subscriptions/{farmId}/events` | Admin Bearer | platform.subscriptions.read | No | - | Yes | 200 | - |
| GET | `/api/v1/admin/subscriptions/{farmId}` | Admin Bearer | platform.subscriptions.read | No | - | - | 200 | - |
| PATCH | `/api/v1/admin/subscriptions/{farmId}` | Admin Bearer | platform.subscriptions.manage | Yes | Yes (Idempotency-Key; 409) | - | 200 | - |

### Admin Support (5)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/support/tickets` | Admin Bearer | platform.support.tickets.read | No | - | Yes | 200 | - |
| POST | `/api/v1/admin/support/tickets` | Admin Bearer | platform.support.tickets.create | No | - | - | 201 | - |
| GET | `/api/v1/admin/support/tickets/{ticketId}` | Admin Bearer | platform.support.tickets.read | No | - | - | 200 | - |
| PATCH | `/api/v1/admin/support/tickets/{ticketId}` | Admin Bearer | dynamic: platform.support.tickets.assign \| platform.support.tickets.update | No | - | - | 200 | assignedAdminId requires platform.support.tickets.assign; priority/status/csatScore requires platform.support.tickets.update. Both are required if both groups are supplied. |
| POST | `/api/v1/admin/support/tickets/{ticketId}/messages` | Admin Bearer | dynamic: platform.support.tickets.notes \| platform.support.tickets.reply | No | - | - | 201 | isInternalNote=true requires platform.support.tickets.notes; otherwise platform.support.tickets.reply. |

### Admin Users (9)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/admin/users` | Admin Bearer | platform.users.read | No | - | Yes | 200 | - |
| GET | `/api/v1/admin/users/deletion-requests` | Admin Bearer | platform.users.deletion.review | No | - | - | 200 | - |
| POST | `/api/v1/admin/users/deletion-requests/{requestId}/decision` | Admin Bearer | platform.users.deletion.review | Yes | - | - | 200 | - |
| GET | `/api/v1/admin/users/{userId}` | Admin Bearer | platform.users.detail.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/users/{userId}/verification` | Admin Bearer | platform.users.verify | Yes | - | - | 201 | - |
| GET | `/api/v1/admin/users/{userId}/sessions` | Admin Bearer | platform.users.sessions.read | No | - | - | 200 | - |
| POST | `/api/v1/admin/users/{userId}/sessions/revoke` | Admin Bearer | platform.users.sessions.revoke | Yes | - | - | 200 | - |
| GET | `/api/v1/admin/users/{userId}/activity` | Admin Bearer | platform.users.activity.read | No | - | Yes | 200 | - |
| PATCH | `/api/v1/admin/users/{userId}/status` | Admin Bearer | dynamic: platform.users.restore \| platform.users.suspend | Yes | - | - | 200 | Requires platform.users.restore when body.status is ACTIVE; otherwise requires platform.users.suspend. |

### Health (3)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/health` | Public | - | No | - | - | 200 | no rate limiter; 403 CORS / 500 only |
| GET | `/api/v1/health/live` | Public | - | No | - | - | 200 | no rate limiter; 403 CORS / 500 only |
| GET | `/api/v1/health/ready` | Public | - | No | - | - | 200 | no rate limiter; 403 CORS / 500 only; 503 when DB unavailable |

### Mobile Auth (5)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| POST | `/api/v1/auth/request-otp` | Public | - | No | - | - | 200 | rate: mobileOtpRateLimiter |
| POST | `/api/v1/auth/verify-otp` | Public | - | No | - | - | 200 | rate: mobileOtpRateLimiter |
| POST | `/api/v1/auth/refresh` | Public | - | No | - | - | 200 | - |
| POST | `/api/v1/auth/logout` | Mobile Bearer | - | No | - | - | 200 | - |
| DELETE | `/api/v1/account` | Mobile Bearer | - | No | - | - | 202 | - |

### Mobile Farm Operations (15)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| PATCH | `/api/v1/ponds/{pondId}` | Mobile Bearer | - | No | - | - | 200 | farm action: pond_write |
| GET | `/api/v1/ponds/{pondId}/cycles` | Mobile Bearer | - | No | - | - | 200 | farm action: cycle_read |
| POST | `/api/v1/ponds/{pondId}/cycles` | Mobile Bearer | - | No | - | - | 201 | farm action: cycle_write |
| POST | `/api/v1/cycles/{cycleId}/close` | Mobile Bearer | - | No | - | - | 200 | farm action: cycle_write |
| POST | `/api/v1/cycles/{cycleId}/stocking-events` | Mobile Bearer | - | No | - | - | 201 | farm action: stocking_write |
| POST | `/api/v1/cycles/{cycleId}/feed-logs` | Mobile Bearer | - | No | Yes (header/clientMutationId; 409) | - | 201 | farm action: feed_log; body omits requestId; x-request-id header present |
| POST | `/api/v1/cycles/{cycleId}/water-logs` | Mobile Bearer | - | No | - | - | 201 | farm action: water_log |
| POST | `/api/v1/cycles/{cycleId}/mortality-logs` | Mobile Bearer | - | No | - | - | 201 | farm action: mortality_log |
| POST | `/api/v1/cycles/{cycleId}/growth-samples` | Mobile Bearer | - | No | - | - | 201 | farm action: growth_log |
| POST | `/api/v1/cycles/{cycleId}/expenses` | Mobile Bearer | - | No | Yes (header/clientMutationId; 409) | - | 201 | farm action: finance_write |
| POST | `/api/v1/expenses/{expenseId}/void` | Mobile Bearer | - | No | - | - | 200 | farm action: finance_void |
| POST | `/api/v1/cycles/{cycleId}/harvests` | Mobile Bearer | - | No | - | - | 201 | farm action: harvest_write |
| POST | `/api/v1/harvests/{harvestId}/sales` | Mobile Bearer | - | No | - | - | 201 | farm action: finance_write |
| POST | `/api/v1/sales/{saleId}/payments` | Mobile Bearer | - | No | - | - | 201 | farm action: finance_write |
| POST | `/api/v1/tasks/{taskId}/complete` | Mobile Bearer | - | No | - | - | 200 | - |

### Mobile Farms (18)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/farms` | Mobile Bearer | - | No | - | - | 200 | - |
| POST | `/api/v1/farms` | Mobile Bearer | - | No | Yes (header/clientMutationId; 409) | - | 201 | - |
| GET | `/api/v1/farms/{farmId}` | Mobile Bearer | - | No | - | - | 200 | farm action: farm_read |
| PATCH | `/api/v1/farms/{farmId}` | Mobile Bearer | - | No | - | - | 200 | farm action: farm_write |
| GET | `/api/v1/farms/{farmId}/members` | Mobile Bearer | - | No | - | - | 200 | farm action: team_manage |
| POST | `/api/v1/farms/{farmId}/members` | Mobile Bearer | - | No | - | - | 201 | farm action: team_manage |
| PATCH | `/api/v1/farms/{farmId}/members/{memberId}/ponds` | Mobile Bearer | - | No | - | - | 200 | farm action: team_manage |
| GET | `/api/v1/farms/{farmId}/ponds` | Mobile Bearer | - | No | - | - | 200 | farm action: pond_read |
| POST | `/api/v1/farms/{farmId}/ponds` | Mobile Bearer | - | No | - | - | 201 | farm action: pond_write |
| POST | `/api/v1/farms/{farmId}/transfers` | Mobile Bearer | - | No | - | - | 201 | farm action: stocking_write |
| GET | `/api/v1/farms/{farmId}/feed-products` | Mobile Bearer | - | No | - | - | 200 | farm action: feed_read |
| POST | `/api/v1/farms/{farmId}/feed-products` | Mobile Bearer | - | No | - | - | 201 | farm action: inventory_manage |
| POST | `/api/v1/farms/{farmId}/feed-purchases` | Mobile Bearer | - | No | - | - | 201 | farm action: inventory_manage |
| POST | `/api/v1/farms/{farmId}/inventory/adjust` | Mobile Bearer | - | No | - | - | 201 | farm action: inventory_manage |
| GET | `/api/v1/farms/{farmId}/expenses` | Mobile Bearer | - | No | - | - | 200 | farm action: finance_read |
| GET | `/api/v1/farms/{farmId}/tasks` | Mobile Bearer | - | No | - | - | 200 | farm action: task_complete |
| POST | `/api/v1/farms/{farmId}/tasks` | Mobile Bearer | - | No | - | - | 201 | farm action: task_manage |
| GET | `/api/v1/farms/{farmId}/subscription` | Mobile Bearer | - | No | - | - | 200 | farm action: farm_read |

### Mobile Notifications (2)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/notifications` | Mobile Bearer | - | No | - | - | 200 | - |
| POST | `/api/v1/notifications/{notificationId}/read` | Mobile Bearer | - | No | - | - | 200 | - |

### Mobile Reports (2)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/reports/cycles/{cycleId}/summary` | Mobile Bearer | - | No | - | - | 200 | farm action: reports_ops |
| GET | `/api/v1/reports/farms/{farmId}/financial-summary` | Mobile Bearer | - | No | - | - | 200 | farm action: reports_finance |

### Mobile Species (1)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/species` | Public | - | No | - | - | 200 | - |

### Mobile Sync (2)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| POST | `/api/v1/sync/push` | Mobile Bearer | - | No | - | - | 200 | - |
| GET | `/api/v1/sync/pull` | Mobile Bearer | - | No | - | - | 200 | - |

### Mobile Users (2)

| Method | Path | Auth | Permission | Step-up | Idempotency | Pagination | Success | Notes |
|---|---|---|---|---:|---|---|---:|---|
| GET | `/api/v1/users/me` | Mobile Bearer | - | No | - | - | 200 | - |
| PATCH | `/api/v1/users/me` | Mobile Bearer | - | No | - | - | 200 | - |
