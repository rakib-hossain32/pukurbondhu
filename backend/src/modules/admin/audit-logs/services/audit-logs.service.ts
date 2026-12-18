import { AuditResult, type Prisma } from "../../../../../generated/prisma/client.js";
import { redactSensitiveObject } from "../../../../common/middleware/redact-sensitive.js";
import { hashIpAddress } from "../../../../common/security/crypto.js";
import type {
  AdminAuditLogDto,
  WriteAdminAuditParams,
} from "../dto/audit-logs.dto.js";
import { toAdminAuditLogDto } from "../mappers/audit-logs.mapper.js";
import {
  auditLogsRepository,
  type AuditLogsRepository,
} from "../repositories/audit-logs.repository.js";
import type { ListAuditLogsQuery } from "../validations/audit-logs.validation.js";

export class AuditLogsService {
  constructor(
    private readonly repo: AuditLogsRepository = auditLogsRepository
  ) {}

  async writeAuditLog(params: WriteAdminAuditParams): Promise<void> {
    const safeBefore =
      params.before !== undefined
        ? (redactSensitiveObject(params.before) as Prisma.InputJsonValue)
        : undefined;
    const safeAfter =
      params.after !== undefined
        ? (redactSensitiveObject(params.after) as Prisma.InputJsonValue)
        : undefined;

    await this.repo.createAuditEntry({
      adminId: params.adminId,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      reason: params.reason,
      requestId: params.requestId,
      ipHash: hashIpAddress(params.ip),
      beforeJson: safeBefore,
      afterJson: safeAfter,
      result: params.result ?? AuditResult.SUCCESS,
    });
  }

  async searchAuditLogs(query: ListAuditLogsQuery): Promise<{
    logs: AdminAuditLogDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, logs } = await this.repo.searchAuditEntries(query);
    return {
      logs: logs.map(toAdminAuditLogDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}

export const auditLogsService = new AuditLogsService();
