# PukurBondhu — Team, Settings & Support Module Implementation Report (`S18`–`S29`)

**Date:** 2026-12-18  
**Scope:** Native Android Team, Activity, Notifications, Sync, Profile, Preferences, Backup/Subscription & Support Screens (`S18`–`S29`) in `mobile/` (`React Native + Expo SDK + TypeScript + Expo Router + Expo SQLite + TanStack Query + Zod`)  
**Catalog Completeness:** Verified [APPROVED_SCREEN_INVENTORY.md](./APPROVED_SCREEN_INVENTORY.md), [SCREEN_REFERENCE_INDEX.md](./SCREEN_REFERENCE_INDEX.md), and [all-31-screens-spec.md](./reference/screen-specifications/all-31-screens-spec.md) — all `31` screens (`S01`–`S29`, including `S06A`, `S06B`, `S06C`) exist and zero `S30+` screens are defined in the catalog.  
**Status:** Verified & Complete (`tsc --noEmit`: 0 errors, `13/13` native SQLite & domain suites passed, `15/15` prototype suites passed, headless Chrome verification `20/20` captures across `360×800`, `393×852`, and `412×915` with `errorCount: 0` & `overflow: false`)

---

## 1. Completed Screens Inventory (`S18`–`S29`)

| Screen ID | Route File | Approved Reference Parity | Implemented Fields, Business Logic & Role Security |
|---|---|---|---|
| **S18** | [team/members.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/team/members.tsx) | `393x852/S18.png` | `PermissionGate` (`owner`, `manager`; blocked for `worker` & `accountant`). `FarmSelector`, live SQLite `listFarmTeamMembers`, role & assigned pond scope badges, `অপেক্ষমাণ` invite activation/revoke controls (`owner` only), `+ আমন্ত্রণ` & `নতুন কর্মী আমন্ত্রণ` (`S19`), and `অনুমতি সেটিংস` (`S20`). |
| **S19** | [team/invite.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/team/invite.tsx) | `393x852/S19.png` | `PermissionGate` (`owner` only; `manager`/`worker`/`accountant` blocked both at route & `inviteFarmMember` repo layer). Captures `কর্মীর নাম *`, BD `মোবাইল নম্বর *`, Role selector (`ম্যানেজার`, `পুকুর কর্মী`, `হিসাবরক্ষক`) with worker privacy notice, multi-select pond scope chips, creates `PENDING` `farm_members` + `member_pond_scope` + `AuditEvent` + outbox entry, plus transparent offline invite SMS gateway notice. |
| **S20** | [team/roles.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/team/roles.tsx) | `393x852/S20.png` | `PermissionGate` (`owner`, `manager`). Security banner, transparent 5-row permission comparison matrix across Owner, Manager, Worker & Accountant, plus live summary cards derived from `ROLE_PERMISSIONS`. |
| **S21** | [team/tasks.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/team/tasks.tsx) (+ Tab 4 in [(tabs)/reports.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/%28tabs%29/reports.tsx)) | `393x852/S21.png` | `PermissionGate` (`owner`, `manager`, `worker`; blocked for `accountant`). Filter chips (`সকল`, `বাকি`, `সম্পন্ন`), interactive checkbox (`toggleTaskCompletion`), Worker pond isolation (`assignedPondIds` / `'m-3'`), `এন্ট্রি` deep link into `S09` with automatic `selectPond`, plus Owner/Manager `+ নতুন কাজ` modal (`createTask`). |
| **S22** | [team/approvals.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/team/approvals.tsx) | `393x852/S22.png` | `PermissionGate` (`owner`, `manager`, `accountant`; `worker` blocked at route & `listApprovalsByFarm` repo layer). **Repository-level BDT masking:** `manager` views titles & requesters with `amount: null` (`!profile.canSeeFinance`). Owner/Manager approve or reject (`resolveApprovalRequest` writing `AuditEvent` & sync outbox); Accountant reviews status read-only and can submit requests via `+ অনুরোধ`. |
| **S23** | [activity.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/activity.tsx) | `393x852/S23.png` | `PermissionGate` (all roles). `listFarmActivityHistory` aggregates SQLite feed, water, mortality, growth, plus (ONLY when `canSeeFinance === true`) expenses, harvests & audit events. Workers strictly restricted to `assignedPondIds` & operational logs only. Filter chips exclude `আর্থিক ও অডিট` for Worker & Manager. |
| **S24** | [notifications.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/notifications.tsx) | `393x852/S24.png` | Wired from Home bell button ([AquaticCanopyHeader.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/features/home/AquaticCanopyHeader.tsx)) & `S26` Profile. Role-scoped `listNotificationsByFarm` filters `target_role IN ('all', role)` so Workers never see receivable due reminders. Supports Read/Unread filter (`সকল · অপঠিত`), `সব পঠিত`, per-card read toggle (`toggleNotificationReadState`), permission-checked deep links, and transparent `PUSH_NOTIFICATIONS_GATEWAY` notice. |
| **S25** | [sync.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/sync.tsx) | `393x852/S25.png` & `state-conflict-sync-center.png` | Wired from header Sync pills & Profile. Inspects live SQLite `sync_meta` & `sync_outbox`, provides switcher for **all 7 sync states** (`synced`, `local`, `pending`, `syncing`, `offline`, `failed`, `conflict`), conflict diff inspection & `resolveSyncConflict` (`KEEP_LOCAL`, `ACCEPT_SERVER`), outbox item list, confirmed `Reset Demo` (`resetLocalDemoDatabase`), and transparent `CLOUD_SYNC_GATEWAY` status. |
| **S26** | [(tabs)/profile.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/%28tabs%29/profile.tsx) | `393x852/S26.png` | Persona avatar monogram, farm/auth badge, persisted role switcher, live permission-filtered hub rows (`S18` with member count, `S22` pending approvals, `S21` pending tasks, `S23` Activity History, `S24` unread notifications, `S25` active sync status, `S27` locale/area/weight summary, `S28` backup/plan, `S29` help/privacy/deletion) & sign out. |
| **S27** | [settings/preferences.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/settings/preferences.tsx) | `393x852/S27.png` | Immediate `বাংলা` / `English` language switch, pond area units (`decimal`, `bigha`, `acre`, `hectare`) + custom Bigha decimal preset/input (`33` / `20` / custom), feed/fish weight unit (`kg` / `maund`), and `দৈনিক খাদ্যের অনুস্মারক` switch persisted to SQLite `app_session`. |
| **S28** | [settings/backup-subscription.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/settings/backup-subscription.tsx) | `393x852/S28.png` | `PermissionGate` (`owner`, `accountant`; blocked for `worker` & `manager`). Performs local SQLite JSON backup export (`generateVerifiedLocalBackup` + `restoreVerifiedLocalBackup` verification modal) and displays transparent non-billing plan interface (`ফ্রি লোকাল মোড`) with explicit `CLOUD_BACKUP_GATEWAY` & `SUBSCRIPTION_BILLING_GATEWAY` blocker notices. |
| **S29** | [settings/support-privacy.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/settings/support-privacy.tsx) | `393x852/S29.png` & `edge-states/E21.png` | Offline FAQ accordion, privacy policy summary, transparent external integration status ledger, helpline placeholder disclosure (`+880 9612-000000`), and **Two-Step Account & Data Deletion** (`E21` modal invoking `eraseAllLocalAccountData` + `signOut`). |

---

## 2. Schema, Repositories & Integration Readiness

- **Schema v9 (`mobile/src/database/migrations.ts`):** Added `weight_unit_pref` and `reminders_enabled` to `app_session` with non-destructive `ensureColumn` upgrades; idempotently seeded all 4 `farm_members` (`m-1`..`m-4`), 3 `tasks` (`task-0`, `task-1`, `task-2`), 2 `approvals` (`ap-1`, `ap-2`), 4 role-scoped `notifications` (`ntf-1`..`ntf-4`), and baseline `audit_events` (`au-seed-1`..`au-seed-3`).
- **Repositories & Session (`team-repository.ts`, `operations-repository.ts`, `integrations.ts`, `session-persistence.ts`):** Implemented full role-enforced local persistence & RBAC redaction across Team invites, Tasks, Approvals, Activity logs, Notifications, Preferences, Local SQLite Backup/Restore, Demo Reset, and Local Data Erasure.

### External Service Integration Status & Blockers (`mobile/src/services/integrations.ts`)
No external cloud service is fabricated or claimed live; `getExternalIntegrationStatuses()` reports `connected: false` by default for all 6 integration gateways:

| Gateway Key | Local Working Capability | Missing External Integration / Blocker |
|---|---|---|
| `auth_otp` | Local Offline Mode & SQLite `app_session` persistence | Live BD SMS OTP provider + backend auth endpoint (`EXPO_PUBLIC_API_URL` + `EXPO_PUBLIC_ENABLE_CLOUD_SYNC`) not connected. |
| `cloud_sync` | SQLite `sync_outbox` queue, idempotent keys, backoff & conflict resolution | Remote sync REST push/pull server endpoint not connected. |
| `cloud_backup` | Full local SQLite JSON backup snapshot export & restore (`v1`) | Encrypted cloud object storage upload API (GCS/S3/Drive) + KMS key flow not connected. |
| `push_notifications` | SQLite in-app `notifications` center, read/unread & reminder preferences | `expo-notifications` native build credentials + FCM server token delivery not connected. |
| `billing` | Free Local Mode with zero hidden charges | Google Play Billing SKUs + backend receipt verification API not connected. |
| `team_sms` | Local `farm_members` invitation ledger & pond-scope persistence | Backend invitation API & automated BD SMS dispatch gateway not connected. |

---

## 3. Verification Results

| Check | Command / Script | Result |
|---|---|---|
| TypeScript check | `cd mobile; .\node_modules\.bin\tsc.cmd --noEmit` | **PASS** (`0` errors) |
| Native SQLite, Domain, Operations, Finance & Team/Settings suite | `node mobile/tests/run-tests.mjs` | **PASS** (`13/13` suites passed, including **Suite 13** verifying `S18`–`S29`, Worker/Manager data isolation, approval amount masking, notifications role scoping, honest `connected: false` gateways, preference round-trips, backup/restore, local data wipe & demo reset) |
| Native Android Metro export | `cd mobile; npx expo export --platform android --output-dir dist-android` | **PASS** (`2197` modules, `6.2MB` `.hbc` bundle + bundled `Inter`, `NotoSansBengali`, `MaterialSymbols` & 3D WebP assets; temporary `dist-android` cleaned up) |
| Web production export + Chrome visual & role checks | `verify-team-settings.mjs` on exported `dist-verify` across `393×852`, `360×800`, `412×915` | **PASS** (`20/20` screenshots captured & inspected across `S18`–`S29`, `S25-Conflict`, `S25` @360 & @412, `S28` backup modal, `S29-E21` delete modal, `S26` & `S23` Worker privacy, and `S22` Manager masked amount; `workerPrivacyVerified: true`, `managerAmountMaskingVerified: true`, `errorCount: 0`, `overflow: false`; temporary `dist-verify` cleaned up) |
| Prototype visual regression | `node tests/verify-pukurbondhu.mjs` | **PASS** (`15/15` suites passed; 31 screens × 4 personas = 124 renders verified; `prototype/` untouched) |

### Visual Refinements Applied During Review
- Removed redundant Sync pills from sub-screens having top-right action buttons (`S18`, `S21`, `S22`) and relocated `সব পঠিত` inline alongside the filter chips on `S24`, preventing Bangla header title truncation (`...`).
- Added `fullWidth` on `size="sm"` action button pairs inside 2-column containers in [team/approvals.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/team/approvals.tsx) and [sync.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/sync.tsx) so Approve/Decline and Conflict Resolution buttons match the 50%–50% layout in `S22.png` and `state-conflict-sync-center.png`.
- Shortened the `S29` header title (`সহায়তা ও গোপনীয়তা`) and helpline button text in [support-privacy.tsx](file:///e:/Rakib%20Hossain/python/ui-design/mobile/src/app/settings/support-privacy.tsx) to avoid horizontal clipping.
