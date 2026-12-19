import type { BackupRecord } from "../../../../../generated/prisma/client.js";
import { evaluateBackupEvidence } from "../../../../common/domain/backup-evidence.js";
import type { AdminBackupRecordDto } from "../dto/backup.dto.js";

type BackupRecordWithAdmin = BackupRecord & {
  initiatedByAdmin?: { id: string; displayName: string } | null;
};

export function toAdminBackupRecordDto(
  record: BackupRecordWithAdmin
): AdminBackupRecordDto {
  const evaluation = evaluateBackupEvidence(record);
  return {
    id: record.id,
    backupType: record.backupType,
    provider: record.provider,
    status: evaluation.status,
    recordedStatus: record.status,
    verified: evaluation.verified,
    verificationReasons: evaluation.reasons,
    sizeBytes: record.sizeBytes !== null ? Number(record.sizeBytes) : null,
    checksumSha256: record.checksumSha256,
    initiatedByAdminId: record.initiatedByAdminId,
    notes: record.notes,
    createdAt: record.createdAt,
    completedAt: record.completedAt,
    ...(record.initiatedByAdmin !== undefined
      ? { initiatedByAdmin: record.initiatedByAdmin }
      : {}),
  };
}
