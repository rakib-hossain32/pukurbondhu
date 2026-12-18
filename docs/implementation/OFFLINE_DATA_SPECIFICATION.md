# PUKURBONDHU — OFFLINE DATA & SYNC QUEUE SPECIFICATION

**Module Location:** `mobile/src/sync/outbox-engine.ts` & `mobile/src/sync/index.ts`  
**Principles:** Never lose a locally saved record; never report `"সিঙ্ক সম্পন্ন"` (`Synced`) without confirmed server receipt; never silently overwrite financial or inventory history.

---

## 1. Outbox Data Structure (`sync_outbox`)

Each offline mutation created through `mobile/src/repositories/*.ts` atomically writes both its local domain entity row(s) and an entry into `sync_outbox`:

- `id`: Local outbox UUID (`sync-...`).
- `clientMutationId`: Globally unique key (`crypto.randomUUID()` when available) guarded by `UNIQUE(client_mutation_id)`. Prevents duplicate server records when retried across unstable 2G/3G networks (`ON CONFLICT(client_mutation_id) DO NOTHING`).
- `entityType` & `entityId`: Target entity identifier (`FARM`, `POND`, `CULTURE_CYCLE`, `FEED_LOG`, `FEED_PURCHASE`, `STOCK_ADJUSTMENT`, `EXPENSE`, `HARVEST_AND_SALE`, `PAYMENT`, etc.).
- `operation`: `CREATE | UPDATE | VOID | ARCHIVE | TRANSFER | CLOSE_CYCLE`.
- `dependsOnId`: Optional parent outbox ID (e.g., `POND` waits on upstream `FARM`) enforced by `listDispatchableSyncOperations`.
- `baseVersion`: Optimistic concurrency version checked against server state on mutable/financial edits.
- `status`: `'PENDING' | 'IN_FLIGHT' | 'FAILED' | 'CONFLICT'`.

---

## 2. Retry Backoff, Crash Recovery & Sync States

- **Cold-Start Crash Recovery (`resetStaleInFlightOperations`):** Any row left `IN_FLIGHT` by an interrupted app kill returns cleanly to `PENDING` on startup without losing mutations or duplicating writes.
- **Exponential Retry Schedule (`computeNextRetryIso`):** Transient errors schedule `nextRetryAt` using `[2, 6, 18, 60, 300]` seconds (`RETRY_BACKOFF_SECONDS`). Non-retryable validation errors or exhausted retries transition to `FAILED` while keeping the record intact locally for user review.
- **Authoritative 7-State Derivation (`computeSyncStatusSnapshot`):**
  1. `conflict`: `conflictCount > 0`
  2. `failed`: `failedCount > 0`
  3. `syncing`: `inFlightCount > 0`
  4. `offline`: `!isOnline`
  5. `pending`: `pendingCount > 0 && hasCloudSession`
  6. `local`: Local-only mode (`!hasCloudSession` and unlinked, or no cloud checkpoint yet)
  7. `synced`: `outbox` completely empty AND `hasCloudSession` AND `lastSyncedAt !== null` (`sync_meta` row updated only inside `markSyncSucceeded`).

---

## 3. Immutable Financial & Conflict Resolution Rules

- **Financial Deletions Forbidden (`voidExpense`):** Voiding an expense never issues `DELETE FROM expenses`. Instead it updates `voided = 1`, records `voided_at`, `voided_by_bn`, `void_reason_bn`, appends an immutable `audit_events` snapshot, and queues `VOID`.
- **Conflict Resolution (`markSyncConflict` / `resolveSyncConflict`):** Server HTTP `409` or stale `baseVersion` stores both snapshots (`conflict_snapshot_json`) and sets `status = 'CONFLICT'`. Explicit resolution requires choosing `'KEEP_LOCAL'`, `'ACCEPT_SERVER'`, or `'COMPENSATING_ADJUSTMENT'`, permanently logging actor, timestamp, and reason into `audit_events`.
