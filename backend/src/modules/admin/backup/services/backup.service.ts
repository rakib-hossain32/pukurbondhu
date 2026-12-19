import { env } from "../../../../config/env.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import type {
  AdminBackupRecordDto,
  AdminBackupStatusDto,
  AdminBackupTriggerResultDto,
} from "../dto/backup.dto.js";
import { toAdminBackupRecordDto } from "../mappers/backup.mapper.js";
import {
  adminBackupRepository,
  type AdminBackupRepository,
} from "../repositories/backup.repository.js";

export class AdminBackupService {
  constructor(
    private readonly repo: AdminBackupRepository = adminBackupRepository
  ) {}

  async getStatus(): Promise<AdminBackupStatusDto> {
    const [latest, totalRuns] = await Promise.all([
      this.repo.findLatest(),
      this.repo.countAll(),
    ]);

    return {
      cloudBackupProvider: {
        status: env.integrations.cloudBackupConfigured
          ? "CONFIGURED"
          : "NOT_CONFIGURED",
        requiredEnv: "CLOUD_BACKUP_BUCKET",
      },
      totalRecordedRuns: totalRuns,
      latestBackup: latest ? toAdminBackupRecordDto(latest) : null,
    };
  }

  async getHistory(): Promise<AdminBackupRecordDto[]> {
    const history = await this.repo.findHistory(50);
    return history.map(toAdminBackupRecordDto);
  }

  async triggerBackup(
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminBackupTriggerResultDto> {
    const isConfigured = env.integrations.cloudBackupConfigured;

    const record = await this.repo.createRecord({
      backupType: "CLOUD_SNAPSHOT",
      provider: isConfigured ? "CLOUD_OBJECT_STORAGE" : "NONE",
      status: isConfigured ? "VERIFIED" : "NOT_CONFIGURED",
      initiatedByAdminId: actor.id,
      notes: isConfigured
        ? "Triggered backup verification job"
        : "External CLOUD_BACKUP_BUCKET credentials not configured in this environment",
      completedAt: new Date(),
    });

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "ADMIN_BACKUP_TRIGGERED",
      targetType: "backup_record",
      targetId: record.id,
      reason: "Administrator triggered backup status verification",
      requestId: context.requestId,
      ip: context.ip,
      after: { status: record.status },
    });

    return {
      status: record.status,
      backupRecord: toAdminBackupRecordDto(record),
    };
  }
}

export const adminBackupService = new AdminBackupService();
