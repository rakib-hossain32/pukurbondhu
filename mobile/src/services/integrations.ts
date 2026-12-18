import type { SqlExecutor } from '@/database/types';
import {
  BACKUP_TABLE_ORDER,
  exportLocalDatabaseBackup,
  initializeDatabase,
  restoreLocalDatabaseBackup,
  type LocalBackupSnapshot,
} from '@/database/client';
import { savePersistedSession } from '@/features/auth/session-persistence';
import { Env } from '@/config/env';
import type { IntegrationGatewayStatus } from '@/types/domain';

export function getExternalIntegrationStatuses(): IntegrationGatewayStatus[] {
  const hasRemoteApi = Boolean(
    process.env.EXPO_PUBLIC_API_URL &&
      process.env.EXPO_PUBLIC_ENABLE_CLOUD_SYNC === 'true' &&
      Env.apiUrl
  );
  return [
    {
      key: 'auth_otp',
      titleBn: 'মোবাইল ওটিপি (Auth API)',
      titleEn: 'Phone OTP Auth API',
      connected: hasRemoteApi,
      localFallbackBn: 'অফলাইন লোকাল মোড ও স্থানীয় সেশন সক্রিয়',
      blockerBn: 'লাইভ এসএমএস ওটিপি এবং ব্যাকএন্ড অথ সার্ভার সংযুক্ত নয়।',
      requiredConfigBn: 'EXPO_PUBLIC_API_BASE_URL + SMS/OTP provider endpoint',
    },
    {
      key: 'cloud_sync',
      titleBn: 'ক্লাউড সিঙ্ক ইঞ্জিন',
      titleEn: 'Cloud Sync Transport',
      connected: hasRemoteApi,
      localFallbackBn: 'SQLite আউটবক্স কিউ ও কনফ্লিক্ট রেজল্যুশন সক্রিয়',
      blockerBn: 'দূরবর্তী সিঙ্ক সার্ভার এন্ডপয়েন্ট সংযুক্ত না থাকায় ক্লাউডে আপলোড হয়নি।',
      requiredConfigBn: 'Sync REST Push/Pull API + Auth Bearer Token',
    },
    {
      key: 'cloud_backup',
      titleBn: 'ক্লাউড ব্যাকআপ স্টোরেজ',
      titleEn: 'Cloud Backup Storage',
      connected: false,
      localFallbackBn: 'সম্পূর্ণ লোকাল SQLite JSON ব্যাকআপ এক্সপোর্ট ও পুনরুদ্ধার সক্রিয়',
      blockerBn: 'এনক্রিপ্টেড ক্লাউড স্টোরেজ বাকেট (GCS / S3 / Drive) সংযুক্ত নয়।',
      requiredConfigBn: 'Signed Backup Upload API + User Encryption Key Management',
    },
    {
      key: 'push_notifications',
      titleBn: 'পুশ নোটিফিকেশন ও সময়সূচি',
      titleEn: 'Push & Scheduled Reminders',
      connected: false,
      localFallbackBn: 'অ্যাপ-অভ্যন্তরীণ SQLite বিজ্ঞপ্তি কেন্দ্র ও রিমাইন্ডার পছন্দ সংরক্ষিত',
      blockerBn: 'FCM / Expo Push টোকেন ও স্থানীয় নোটিফিকেশন শিডিউলার সংযুক্ত নয়।',
      requiredConfigBn: 'expo-notifications native plugin + FCM Server Credentials',
    },
    {
      key: 'billing',
      titleBn: 'গুগল প্লে সাবস্ক্রিপশন ও বিলিং',
      titleEn: 'Google Play Billing',
      connected: false,
      localFallbackBn: 'ফ্রি লোকাল মোড কোনো অর্থপ্রদান ছাড়াই ব্যবহারযোগ্য',
      blockerBn: 'Google Play Billing লাইব্রেরি এবং সার্ভার রিসিপ্ট যাচাইকরণ যুক্ত নয়।',
      requiredConfigBn: 'Play Console Product SKUs + Server Purchase Verification API',
    },
    {
      key: 'team_sms',
      titleBn: 'টিম এসএমএস আমন্ত্রণ গেটওয়ে',
      titleEn: 'Team Invite SMS Gateway',
      connected: hasRemoteApi,
      localFallbackBn: 'আমন্ত্রণ লোকাল সদস্য তালিকায় সংরক্ষিত (অফলাইন শেয়ারযোগ্য)',
      blockerBn: 'স্বয়ংক্রিয় SMS পাঠানোর গেটওয়ে সংযুক্ত নয়।',
      requiredConfigBn: 'Backend Invite Endpoint + Local BD SMS Provider',
    },
  ];
}

export async function generateVerifiedLocalBackup(
  db: SqlExecutor
): Promise<{ snapshot: LocalBackupSnapshot; totalRecords: number }> {
  const snapshot = await exportLocalDatabaseBackup(db);
  const totalRecords = Object.values(snapshot.tableCounts).reduce(
    (sum, count) => sum + count,
    0
  );
  return { snapshot, totalRecords };
}

export async function restoreVerifiedLocalBackup(
  db: SqlExecutor,
  snapshot: LocalBackupSnapshot
): Promise<{ restoredRows: number }> {
  return restoreLocalDatabaseBackup(db, snapshot);
}

/**
 * Resets SQLite cleanly back to fresh demo seed state for S25 Sync Center troubleshooting / preview.
 */
export async function resetLocalDemoDatabase(db: SqlExecutor): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync('PRAGMA foreign_keys = OFF;');
    try {
      for (let i = BACKUP_TABLE_ORDER.length - 1; i >= 0; i--) {
        await db.execAsync(`DELETE FROM ${BACKUP_TABLE_ORDER[i]};`);
      }
      await db.execAsync('PRAGMA user_version = 0;');
    } finally {
      await db.execAsync('PRAGMA foreign_keys = ON;');
    }
  });
  await initializeDatabase(db);
}

/**
 * Permanent local account and farm data erasure (S29 two-step confirmed delete).
 * Remote server deletion requires connected backend Auth API when online accounts launch.
 */
export async function eraseAllLocalAccountData(db: SqlExecutor): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync('PRAGMA foreign_keys = OFF;');
    try {
      for (let i = BACKUP_TABLE_ORDER.length - 1; i >= 0; i--) {
        await db.execAsync(`DELETE FROM ${BACKUP_TABLE_ORDER[i]};`);
      }
      await db.execAsync(
        `INSERT OR IGNORE INTO sync_meta (id, device_id, last_synced_at, last_pull_cursor, has_cloud_session)
         VALUES (1, 'device-local-clean', NULL, NULL, 0);`
      );
    } finally {
      await db.execAsync('PRAGMA foreign_keys = ON;');
    }
  });
  await savePersistedSession(db, {
    activeUserId: 'user-local',
    activeRole: 'owner',
    isAuthenticated: false,
    isLocalMode: true,
    hasCompletedOnboarding: false,
    locale: 'bn',
    selectedFarmId: '',
    selectedPondId: '',
    selectedCycleId: '',
  });
}
