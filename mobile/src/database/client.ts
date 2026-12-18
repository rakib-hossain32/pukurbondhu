import { Env } from '@/config/env';
import { runSchemaMigrations } from './migrations';
import type { SqlExecutor } from './types';

export type { SqlExecutor, SqlRunResult } from './types';
export { generateLocalId } from './types';
export { CURRENT_SCHEMA_VERSION, runSchemaMigrations } from './migrations';
export {
  exportLocalDatabaseBackup,
  restoreLocalDatabaseBackup,
  BACKUP_TABLE_ORDER,
  type LocalBackupSnapshot,
} from './backup';

export async function initializeDatabase(db: SqlExecutor): Promise<void> {
  await runSchemaMigrations(db, { enableDemoSeed: Env.enableDemoSeed });
}
