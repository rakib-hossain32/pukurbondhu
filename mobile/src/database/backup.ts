import { CURRENT_SCHEMA_VERSION } from './migrations';
import type { SqlExecutor } from './types';

export const BACKUP_TABLE_ORDER = [
  'users',
  'farms',
  'species',
  'ponds',
  'farm_members',
  'member_pond_scope',
  'culture_cycles',
  'stocking_events',
  'fish_transfers',
  'feed_products',
  'feed_purchases',
  'feed_logs',
  'inventory_movements',
  'water_quality_logs',
  'mortality_logs',
  'growth_samples',
  'expenses',
  'harvests',
  'sales',
  'payments',
  'notifications',
  'tasks',
  'approvals',
  'audit_events',
  'sync_outbox',
  'sync_meta',
] as const;

export type BackupTableName = (typeof BACKUP_TABLE_ORDER)[number];

export interface LocalBackupSnapshot {
  format: 'pukurbondhu-local-backup-v1';
  schemaVersion: number;
  exportedAt: string;
  tableCounts: Record<BackupTableName, number>;
  data: Record<BackupTableName, Record<string, unknown>[]>;
}

export async function exportLocalDatabaseBackup(
  db: SqlExecutor
): Promise<LocalBackupSnapshot> {
  const versionRow = await db.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version'
  );
  const schemaVersion = versionRow?.user_version ?? CURRENT_SCHEMA_VERSION;

  const data = {} as Record<BackupTableName, Record<string, unknown>[]>;
  const tableCounts = {} as Record<BackupTableName, number>;

  for (const table of BACKUP_TABLE_ORDER) {
    const rows = await db.getAllAsync<Record<string, unknown>>(
      `SELECT * FROM ${table}`
    );
    data[table] = rows;
    tableCounts[table] = rows.length;
  }

  return {
    format: 'pukurbondhu-local-backup-v1',
    schemaVersion,
    exportedAt: new Date().toISOString(),
    tableCounts,
    data,
  };
}

export async function restoreLocalDatabaseBackup(
  db: SqlExecutor,
  snapshot: LocalBackupSnapshot
): Promise<{ restoredRows: number }> {
  if (snapshot.format !== 'pukurbondhu-local-backup-v1') {
    throw new Error('Invalid backup format');
  }
  if (snapshot.schemaVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Backup schema version ${snapshot.schemaVersion} is newer than supported version ${CURRENT_SCHEMA_VERSION}`
    );
  }

  let restoredRows = 0;

  await db.withTransactionAsync(async () => {
    await db.execAsync('PRAGMA foreign_keys = OFF;');

    try {
      // Clear child-to-parent order
      for (let i = BACKUP_TABLE_ORDER.length - 1; i >= 0; i--) {
        const table = BACKUP_TABLE_ORDER[i];
        await db.execAsync(`DELETE FROM ${table};`);
      }

      // Restore parent-to-child order
      for (const table of BACKUP_TABLE_ORDER) {
        const rows = snapshot.data[table] ?? [];
        for (const row of rows) {
          const cols = Object.keys(row);
          if (cols.length === 0) continue;
          const placeholders = cols.map(() => '?').join(', ');
          const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`;
          const values = cols.map((c) => row[c]);
          await db.runAsync(sql, ...values);
          restoredRows += 1;
        }
      }
    } finally {
      await db.execAsync('PRAGMA foreign_keys = ON;');
    }
  });

  return { restoredRows };
}
