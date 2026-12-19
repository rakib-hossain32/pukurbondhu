export interface AdminBackupRecordDto {
  id: string;
  backupType: string;
  provider: string;
  status: string;
  sizeBytes: number | null;
  checksumSha256: string | null;
  initiatedByAdminId: string | null;
  notes: string;
  createdAt: Date;
  completedAt: Date | null;
  initiatedByAdmin?: { id: string; displayName: string } | null;
}

export interface AdminBackupProviderStatusDto {
  status: "CONFIGURED" | "NOT_CONFIGURED";
  requiredEnv: string;
}

export interface AdminBackupStatusDto {
  cloudBackupProvider: AdminBackupProviderStatusDto;
  totalRecordedRuns: number;
  latestBackup: AdminBackupRecordDto | null;
}

export interface AdminBackupTriggerResultDto {
  status: string;
  backupRecord: AdminBackupRecordDto;
}
