# PukurBondhu — Offline-First, Queue & Sync Conflict Architecture

Directly implements **PRD §14**, **PRD §18.2**, **Audit `DATABASE_AND_API_GAP_ANALYSIS.md`**, and the **7 Approved Sync States** visible in `S25` (`prototype/js/screens-team.js`).

---

## 1. Authoritative 7-State Synchronization Machine

The UI **never** displays `"সিঙ্ক সম্পন্ন"` (`Synced`) until verified by a canonical HTTP `200`/`201` acknowledgement from `/api/v1/sync/push` or `/api/v1/<resource>`:

| State Key | User Message (`BN` / `EN`) | Entry Condition | Next Transition |
|---|---|---|---|
| `offline` | অফলাইন / `Offline` | `NetInfo.isConnected === false` or unreachable | Queues local mutations cleanly -> `local` / `pending` |
| `local` | লোকালি সংরক্ষিত / `Saved locally` | Local-only mode (`no cloud JWT`) OR record committed to SQLite cleanly without cloud link | Remains safe locally; upgrades on account link / OTP claim |
| `pending` | সিঙ্কের অপেক্ষায় (N) / `Waiting to sync (N)` | `COUNT(*) FROM sync_outbox WHERE status IN ('PENDING','RETRYING') > 0` | Enters `syncing` when online worker triggers |
| `syncing` | সিঙ্ক হচ্ছে... / `Syncing...` | Active batch `/sync/push` + `/sync/pull` request in flight | `synced` (0 pending), `failed`, or `conflict` |
| `synced` | সিঙ্ক সম্পন্ন / `Synced` | `sync_outbox` empty AND latest server pull cursor acknowledged | Returns to `pending` upon any new offline write |
| `failed` | সিঙ্ক ব্যর্থ / `Sync failed` | Persistent `4xx` / max retries exhausted; item remains visible in `S25` | Manual Retry or Fix Validation from `S25` |
| `conflict` | কনফ্লিক্ট পর্যালোচনা / `Conflict needs review` | Server HTTP `409 Conflict` / version mismatch detected | Explicit user decision in `S25` (Keep Mine / Accept Server / Compensating Adjustment) |

---

## 2. Outbox Table & Dependency Ordering

### Local Outbox Schema (`sync_outbox`)
- `id` (`TEXT PRIMARY KEY` UUID v4)
- `client_mutation_id` (`TEXT UNIQUE NOT NULL`) — reused identically as HTTP `Idempotency-Key` header across retries
- `entity_type` (`TEXT NOT NULL`) — e.g. `FARM`, `POND`, `CYCLE`, `STOCKING`, `FEED_LOG`, `EXPENSE`, `SALE`, `PAYMENT`
- `entity_id` (`TEXT NOT NULL`)
- `operation` (`TEXT NOT NULL`) — `CREATE`, `UPDATE`, `VOID`, `ARCHIVE`, `TRANSFER`
- `depends_on_id` (`TEXT NULL`) — enforces parent-before-child execution order
- `payload_json` (`TEXT NOT NULL`) — canonical ISO-8601 UTC timestamps & numeric amounts (serialized cleanly)
- `base_version` (`INTEGER NULL`) — optimistic concurrency tag for mutable profiles
- `attempts` (`INTEGER DEFAULT 0`), `next_retry_at` (`TEXT`), `last_error` (`TEXT`), `status` (`PENDING` | `IN_FLIGHT` | `FAILED` | `CONFLICT`)

### Strict Topological Ordering
1. `User / Local Claim` -> `Farm` -> `Pond` -> `CultureCycle` -> `StockingEvent / FeedPurchase` -> `FeedLog / WaterLog / Mortality / Growth / Expense / Harvest / Sale / Payment`.
2. If an upstream `Farm` creation fails, downstream `Pond` writes stay paused rather than firing orphan `404` requests.

---

## 3. Idempotent Sync Engine & Conflict Resolution

### A. Retry & Backoff Strategy
- **Network / Timeout / HTTP `5xx`:** Exponential backoff (`2s`, `6s`, `18s`, `60s`, `300s`) with jitter; **never** drops the outbox row.
- **HTTP `422` Validation Failure:** Stops automated retries for that record (`status = 'FAILED'`), persists `last_error`, surfaces badge in `S25` so the user fixes/voids the invalid entry.
- **Photo/Receipt Attachments:** Uploaded out-of-band via signed object-storage URL (`checksum` + compressed JPEG/WebP) **after** canonical metadata succeeds so large photos never block critical text/number records on 2G/3G pond networks.

### B. Conflict Rules by Domain (PRD §14.3)
- **Append-Only Logs (`FeedLog`, `WaterQualityLog`, `MortalityLog`, `Payment`):** Deduplicated purely by `clientMutationId` on Postgres unique constraint. Retrying the exact request `5` times creates **at most `1` server record** and returns the canonical cached HTTP `200`/`201` response.
- **Mutable Operational Metadata (`Farm`, `Pond`):** Base-version check; concurrent edits flag visibility or controlled last-write-wins with `AuditEvent`.
- **Financial & Inventory Mutations (`Expense`, `FeedPurchase`, `StockAdjustment`, `Sale`, `Cycle Close`):** **Blind last-write-wins is FORBIDDEN.** Server rejects stale `base_version` with HTTP `409` + both server/local snapshots, marking `status = 'CONFLICT'` in SQLite and rendering the exact comparison card shown in `reference/edge-states/state-conflict-sync-center.png` (`আপনার ফোন` vs `ম্যানেজার / সার্ভার` -> explicit resolution or compensating reversal event).

---

## 4. Data Recovery & Local Safety
- **App Crash Mid-Sync:** WAL journal guarantees atomic SQLite commits; stale `IN_FLIGHT` rows reset to `PENDING` cleanly on app restart without duplicate writes (guarded by `client_mutation_id`).
- **Migration Failure Safety:** Schema version (`PRAGMA user_version`) checks wrap migrations in transactions with pre-migration snapshot export (`S28` backup hook) — **never** silently wiping farmer data on upgrade.
- **Account Claim Flow:** When a Local Mode user signs in via OTP (`S03`), all `LOCAL_ONLY` records stamped with `local_profile_uuid` are queued safely into `sync_outbox` with farm ownership assignment under `/api/v1/auth/claim-local`.
