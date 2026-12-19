import type { BackupRecord } from "../../../../../generated/prisma/client.js";
import type { AdminBackupRecordDto } from "../dto/backup.dto.js";

type BackupRecordWithAdmin = BackupRecord & {
  initiatedByAdmin?: { id: string; displayName: string } | null;
};

export function toAdminBackupRecordDto(
  record: BackupRecordWithAdmin
): AdminBackupRecordDto {
  return {
    id: record.id,
    backupType: record.backupType,
    provider: record.provider,
    status: record.status,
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
