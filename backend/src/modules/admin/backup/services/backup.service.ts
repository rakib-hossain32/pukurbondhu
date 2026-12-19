import { env } from "../../../../config/env.js";
import { evaluateBackupEvidence } from "../../../../common/domain/backup-evidence.js";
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

export interface BackupIntegrationConfig {
  cloudBackupConfigured: boolean;
}

function defaultBackupIntegrationConfig(): BackupIntegrationConfig {
  return {
    cloudBackupConfigured: env.integrations.cloudBackupConfigured,
  };
}

export class AdminBackupService {
  constructor(
    private readonly repo: AdminBackupRepository = adminBackupRepository,
    private readonly integrations: BackupIntegrationConfig = defaultBackupIntegrationConfig()
  ) {}

  async getStatus(): Promise<AdminBackupStatusDto> {
    const [latest, totalRuns, verifiedCandidates] = await Promise.all([
      this.repo.findLatest(),
      this.repo.countAll(),
      this.repo.findVerifiedCandidates(10),
    ]);

    const latestEvaluation = latest ? evaluateBackupEvidence(latest) : null;
    const verifiedCandidate =
      verifiedCandidates.find(
        (record) => evaluateBackupEvidence(record).verified
      ) ?? null;

    return {
      cloudBackupProvider: {
        status: this.integrations.cloudBackupConfigured
          ? "CONFIGURED"
          : "NOT_CONFIGURED",
        requiredEnv: "CLOUD_BACKUP_BUCKET",
      },
      backupExecution: {
        implemented: false,
        verifiedStatusRequiresEvidence: true,
        evidenceRequirements: [
          "Recorded status VERIFIED",
          "Non-placeholder provider",
          "sizeBytes greater than zero",
          "checksumSha256 (64 hex characters)",
          "completedAt timestamp",
        ],
        recordOnlyNote:
          "POST /backup/trigger records an audited request only. No cloud backup executor is implemented in this build, so the trigger never produces VERIFIED.",
      },
      totalRecordedRuns: totalRuns,
      latestBackup: latest ? toAdminBackupRecordDto(latest) : null,
      latestBackupVerification: latestEvaluation
        ? {
            status: latestEvaluation.status,
            verified: latestEvaluation.verified,
            reasons: latestEvaluation.reasons,
          }
        : null,
      latestVerifiedBackup: verifiedCandidate
        ? toAdminBackupRecordDto(verifiedCandidate)
        : null,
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
    const configured = this.integrations.cloudBackupConfigured;
    const now = new Date();

    return this.repo.withTransaction(async (tx) => {
      const record = await this.repo.createRecordTx(tx, {
        backupType: "RECORD_ONLY",
        provider: configured ? "UNIMPLEMENTED" : "NONE",
        status: configured ? "FAILED" : "NOT_CONFIGURED",
        initiatedByAdminId: actor.id,
        notes: configured
          ? "Record-only trigger: no backup executor is implemented in this build. Provider configuration alone does not create or verify a backup."
          : "Record-only trigger: CLOUD_BACKUP_BUCKET is not configured. No backup was created or verified.",
        completedAt: now,
      });

      const evaluation = evaluateBackupEvidence(record);
      const reasons = configured
        ? [
            "Backup execution is not implemented in this build; provider configuration alone is not verification.",
          ]
        : ["Backup provider is not configured; no backup was created."];

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "ADMIN_BACKUP_TRIGGERED",
          targetType: "backup_record",
          targetId: record.id,
          reason:
            "Administrator requested a backup trigger; only a record-only entry was created",
          requestId: context.requestId,
          ip: context.ip,
          after: {
            status: evaluation.status,
            recordedStatus: record.status,
            verified: evaluation.verified,
            backupType: record.backupType,
          },
        },
        tx
      );

      return {
        status: evaluation.status,
        verified: evaluation.verified,
        verificationReasons: reasons,
        backupRecord: toAdminBackupRecordDto(record),
      };
    });
  }
}

export const adminBackupService = new AdminBackupService();
