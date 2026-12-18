import { useSessionStore } from '@/services/session-store';
import type { SyncState } from '@/types/domain';

interface SyncMeta {
  key: SyncState;
  labelBn: string;
  labelEn: string;
  tone: 'positive' | 'warning' | 'danger' | 'offline';
}

const SYNC_MAP: Record<SyncState, SyncMeta> = {
  synced: { key: 'synced', labelBn: 'সিঙ্ক সম্পন্ন', labelEn: 'Synced', tone: 'positive' },
  local: { key: 'local', labelBn: 'লোকালি সংরক্ষিত', labelEn: 'Saved locally', tone: 'offline' },
  pending: { key: 'pending', labelBn: 'সিঙ্কের অপেক্ষায়', labelEn: 'Waiting to sync', tone: 'warning' },
  syncing: { key: 'syncing', labelBn: 'সিঙ্ক হচ্ছে...', labelEn: 'Syncing...', tone: 'positive' },
  offline: { key: 'offline', labelBn: 'অফলাইন', labelEn: 'Offline', tone: 'offline' },
  failed: { key: 'failed', labelBn: 'সিঙ্ক ব্যর্থ', labelEn: 'Sync failed', tone: 'danger' },
  conflict: { key: 'conflict', labelBn: 'কনফ্লিক্ট পর্যালোচনা', labelEn: 'Conflict needs review', tone: 'danger' },
};

export function useSyncStatus() {
  const syncState = useSessionStore((s) => s.syncState);
  const locale = useSessionStore((s) => s.locale);
  const meta = SYNC_MAP[syncState];
  return {
    ...meta,
    label: locale === 'en' ? meta.labelEn : meta.labelBn,
  };
}
