import { generateLocalId, type SqlExecutor } from '@/database/types';
import type {
  SyncMetadata,
  SyncOperationType,
  SyncOutboxRow,
  SyncOutboxStatus,
  SyncState,
} from '@/types/domain';

export const RETRY_BACKOFF_SECONDS = [2, 6, 18, 60, 300] as const;

export function generateClientMutationId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `mut-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
}

export function computeNextRetryIso(
  attemptsAfterFailure: number,
  now: Date = new Date()
): string {
  const idx = Math.min(
    Math.max(attemptsAfterFailure - 1, 0),
    RETRY_BACKOFF_SECONDS.length - 1
  );
  const delayMs = RETRY_BACKOFF_SECONDS[idx] * 1000;
  return new Date(now.getTime() + delayMs).toISOString();
}

interface OutboxDbRow {
  id: string;
  client_mutation_id: string;
  entity_type: string;
  entity_id: string;
  operation: SyncOperationType;
  depends_on_id: string | null;
  payload_json: string;
  base_version: number | null;
  status: SyncOutboxStatus;
  attempts: number;
  next_retry_at: string | null;
  last_error: string | null;
  conflict_snapshot_json: string | null;
  created_at: string;
  updated_at: string;
}

function mapOutboxRow(r: OutboxDbRow): SyncOutboxRow {
  return {
    id: r.id,
    clientMutationId: r.client_mutation_id,
    entityType: r.entity_type,
    entityId: r.entity_id,
    operation: r.operation,
    dependsOnId: r.depends_on_id,
    payloadJson: r.payload_json,
    baseVersion: r.base_version,
    status: r.status,
    attempts: r.attempts,
    nextRetryAt: r.next_retry_at,
    lastError: r.last_error,
    conflictSnapshotJson: r.conflict_snapshot_json,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function enqueueSyncOperation(
  db: SqlExecutor,
  params: {
    entityType: string;
    entityId: string;
    operation: SyncOperationType;
    payload: unknown;
    dependsOnId?: string | null;
    baseVersion?: number | null;
    clientMutationId?: string;
  }
): Promise<SyncOutboxRow> {
  const id = generateLocalId('sync');
  const clientMutationId = params.clientMutationId ?? generateClientMutationId();
  const payloadJson = JSON.stringify(params.payload);
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO sync_outbox (
       id, client_mutation_id, entity_type, entity_id, operation,
       depends_on_id, payload_json, base_version, status, attempts,
       next_retry_at, last_error, conflict_snapshot_json, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, NULL, NULL, NULL, ?, ?)
     ON CONFLICT(client_mutation_id) DO NOTHING`,
    id,
    clientMutationId,
    params.entityType,
    params.entityId,
    params.operation,
    params.dependsOnId ?? null,
    payloadJson,
    params.baseVersion ?? null,
    now,
    now
  );

  const stored = await db.getFirstAsync<OutboxDbRow>(
    'SELECT * FROM sync_outbox WHERE client_mutation_id = ?',
    clientMutationId
  );
  if (!stored) {
    throw new Error('Failed to enqueue sync operation');
  }
  return mapOutboxRow(stored);
}

/**
 * Recover crashed IN_FLIGHT operations cleanly back to PENDING without dropping rows.
 */
export async function resetStaleInFlightOperations(db: SqlExecutor): Promise<number> {
  const now = new Date().toISOString();
  const res = await db.runAsync(
    `UPDATE sync_outbox SET status = 'PENDING', updated_at = ? WHERE status = 'IN_FLIGHT'`,
    now
  );
  return res.changes;
}

/**
 * Lists PENDING operations eligible for sync whose upstream dependency (if any) is no longer blocked in outbox.
 */
export async function listDispatchableSyncOperations(
  db: SqlExecutor,
  nowIso: string = new Date().toISOString()
): Promise<SyncOutboxRow[]> {
  const rows = await db.getAllAsync<OutboxDbRow>(
    `SELECT * FROM sync_outbox o
     WHERE o.status = 'PENDING'
       AND (o.next_retry_at IS NULL OR o.next_retry_at <= ?)
       AND (
         o.depends_on_id IS NULL
         OR NOT EXISTS (
           SELECT 1 FROM sync_outbox parent WHERE parent.id = o.depends_on_id
         )
       )
     ORDER BY o.created_at ASC`,
    nowIso
  );
  return rows.map(mapOutboxRow);
}

export async function listAllOutboxOperations(
  db: SqlExecutor
): Promise<SyncOutboxRow[]> {
  const rows = await db.getAllAsync<OutboxDbRow>(
    'SELECT * FROM sync_outbox ORDER BY created_at DESC'
  );
  return rows.map(mapOutboxRow);
}

export async function markSyncInFlight(
  db: SqlExecutor,
  operationId: string
): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE sync_outbox SET status = 'IN_FLIGHT', updated_at = ? WHERE id = ?`,
    now,
    operationId
  );
}

export async function markSyncSucceeded(
  db: SqlExecutor,
  operationId: string,
  options: { syncedAt?: string; pullCursor?: string | null } = {}
): Promise<void> {
  const syncedAt = options.syncedAt ?? new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM sync_outbox WHERE id = ?', operationId);
    if (options.pullCursor !== undefined) {
      await db.runAsync(
        'UPDATE sync_meta SET last_synced_at = ?, last_pull_cursor = ? WHERE id = 1',
        syncedAt,
        options.pullCursor
      );
    } else {
      await db.runAsync(
        'UPDATE sync_meta SET last_synced_at = ? WHERE id = 1',
        syncedAt
      );
    }
  });
}

export async function markSyncFailed(
  db: SqlExecutor,
  operationId: string,
  params: {
    errorMessage: string;
    retryable: boolean;
    now?: Date;
  }
): Promise<SyncOutboxRow> {
  const now = params.now ?? new Date();
  const row = await db.getFirstAsync<OutboxDbRow>(
    'SELECT * FROM sync_outbox WHERE id = ?',
    operationId
  );
  if (!row) {
    throw new Error(`Sync operation not found: ${operationId}`);
  }

  const attempts = row.attempts + 1;
  const nextStatus: SyncOutboxStatus =
    params.retryable && attempts < 8 ? 'PENDING' : 'FAILED';
  const nextRetryAt =
    nextStatus === 'PENDING' ? computeNextRetryIso(attempts, now) : null;
  const nowIso = now.toISOString();

  await db.runAsync(
    `UPDATE sync_outbox
     SET status = ?, attempts = ?, next_retry_at = ?, last_error = ?, updated_at = ?
     WHERE id = ?`,
    nextStatus,
    attempts,
    nextRetryAt,
    params.errorMessage,
    nowIso,
    operationId
  );

  const updated = await db.getFirstAsync<OutboxDbRow>(
    'SELECT * FROM sync_outbox WHERE id = ?',
    operationId
  );
  return mapOutboxRow(updated!);
}

export async function markSyncConflict(
  db: SqlExecutor,
  operationId: string,
  params: {
    serverSnapshot: unknown;
    errorMessage: string;
  }
): Promise<SyncOutboxRow> {
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE sync_outbox
     SET status = 'CONFLICT',
         last_error = ?,
         conflict_snapshot_json = ?,
         updated_at = ?
     WHERE id = ?`,
    params.errorMessage,
    JSON.stringify(params.serverSnapshot),
    now,
    operationId
  );

  const updated = await db.getFirstAsync<OutboxDbRow>(
    'SELECT * FROM sync_outbox WHERE id = ?',
    operationId
  );
  if (!updated) {
    throw new Error(`Sync operation not found: ${operationId}`);
  }
  return mapOutboxRow(updated);
}

export type ConflictResolutionStrategy =
  | 'KEEP_LOCAL'
  | 'ACCEPT_SERVER'
  | 'COMPENSATING_ADJUSTMENT';

export async function resolveSyncConflict(
  db: SqlExecutor,
  params: {
    operationId: string;
    farmId: string;
    strategy: ConflictResolutionStrategy;
    newBaseVersion?: number | null;
    actorId: string;
    actorNameBn: string;
    reasonBn: string;
  }
): Promise<void> {
  const row = await db.getFirstAsync<OutboxDbRow>(
    'SELECT * FROM sync_outbox WHERE id = ?',
    params.operationId
  );
  if (!row) {
    throw new Error(`Conflict operation not found: ${params.operationId}`);
  }
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn,
         reason_bn, previous_json, next_json, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      generateLocalId('au'),
      params.farmId,
      row.entity_type,
      row.entity_id,
      `সিঙ্ক কনফ্লিক্ট সমাধান (${params.strategy})`,
      params.actorId,
      params.actorNameBn,
      params.reasonBn,
      row.conflict_snapshot_json,
      row.payload_json,
      now
    );

    if (params.strategy === 'ACCEPT_SERVER') {
      await db.runAsync('DELETE FROM sync_outbox WHERE id = ?', row.id);
    } else if (params.strategy === 'KEEP_LOCAL') {
      await db.runAsync(
        `UPDATE sync_outbox
         SET status = 'PENDING',
             base_version = COALESCE(?, base_version),
             next_retry_at = NULL,
             last_error = NULL,
             updated_at = ?
         WHERE id = ?`,
        params.newBaseVersion ?? null,
        now,
        row.id
      );
    } else {
      // COMPENSATING_ADJUSTMENT: archive the stale conflicted mutation & enqueue explicit compensating entry
      await db.runAsync('DELETE FROM sync_outbox WHERE id = ?', row.id);
      await enqueueSyncOperation(db, {
        entityType: row.entity_type,
        entityId: row.entity_id,
        operation: 'CREATE',
        payload: {
          compensatingFor: row.client_mutation_id,
          reasonBn: params.reasonBn,
          originalPayload: JSON.parse(row.payload_json),
        },
      });
    }
  });
}

export async function getSyncMetadata(db: SqlExecutor): Promise<SyncMetadata> {
  const row = await db.getFirstAsync<{
    device_id: string;
    last_synced_at: string | null;
    last_pull_cursor: string | null;
    has_cloud_session: number;
  }>('SELECT * FROM sync_meta WHERE id = 1');

  return {
    deviceId: row?.device_id ?? 'device-local-1',
    lastSyncedAt: row?.last_synced_at ?? null,
    lastPullCursor: row?.last_pull_cursor ?? null,
    hasCloudSession: Boolean(row?.has_cloud_session),
  };
}

export async function setCloudSessionStatus(
  db: SqlExecutor,
  hasCloudSession: boolean
): Promise<void> {
  await db.runAsync(
    'UPDATE sync_meta SET has_cloud_session = ? WHERE id = 1',
    hasCloudSession ? 1 : 0
  );
}

export interface SyncStatusSnapshot {
  state: SyncState;
  pendingCount: number;
  inFlightCount: number;
  failedCount: number;
  conflictCount: number;
  lastSyncedAt: string | null;
}

export async function computeSyncStatusSnapshot(
  db: SqlExecutor,
  options: { isOnline: boolean; hasCloudSession?: boolean }
): Promise<SyncStatusSnapshot> {
  const counts = await db.getAllAsync<{ status: SyncOutboxStatus; cnt: number }>(
    'SELECT status, COUNT(*) as cnt FROM sync_outbox GROUP BY status'
  );
  const meta = await getSyncMetadata(db);

  const map: Record<SyncOutboxStatus, number> = {
    PENDING: 0,
    IN_FLIGHT: 0,
    FAILED: 0,
    CONFLICT: 0,
  };
  for (const row of counts) {
    map[row.status] = row.cnt;
  }

  const cloudActive = options.hasCloudSession ?? meta.hasCloudSession;
  let state: SyncState;
  if (map.CONFLICT > 0) {
    state = 'conflict';
  } else if (map.FAILED > 0) {
    state = 'failed';
  } else if (map.IN_FLIGHT > 0) {
    state = 'syncing';
  } else if (!options.isOnline) {
    state = 'offline';
  } else if (map.PENDING > 0) {
    state = cloudActive ? 'pending' : 'local';
  } else {
    state = cloudActive && meta.lastSyncedAt ? 'synced' : 'local';
  }

  return {
    state,
    pendingCount: map.PENDING,
    inFlightCount: map.IN_FLIGHT,
    failedCount: map.FAILED,
    conflictCount: map.CONFLICT,
    lastSyncedAt: meta.lastSyncedAt,
  };
}
