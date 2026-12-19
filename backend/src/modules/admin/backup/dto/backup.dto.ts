export interface AdminBackupRecordDto {
  id: string;
  backupType: string;
  provider: string;
  status: string;
  recordedStatus: string;
  verified: boolean;
  verificationReasons: string[];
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

export interface AdminBackupExecutionStatusDto {
  implemented: false;
  verifiedStatusRequiresEvidence: true;
  evidenceRequirements: string[];
  recordOnlyNote: string;
}

export interface AdminBackupStatusDto {
  cloudBackupProvider: AdminBackupProviderStatusDto;
  backupExecution: AdminBackupExecutionStatusDto;
  totalRecordedRuns: number;
  latestBackup: AdminBackupRecordDto | null;
  latestBackupVerification: {
    status: string;
    verified: boolean;
    reasons: string[];
  } | null;
  latestVerifiedBackup: AdminBackupRecordDto | null;
}

export interface AdminBackupTriggerResultDto {
  status: string;
  verified: boolean;
  verificationReasons: string[];
  backupRecord: AdminBackupRecordDto;
}
