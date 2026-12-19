import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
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
    await writeAdminAuditLog(params);
  }

  async searchAuditLogs(
    query: ListAuditLogsQuery,
    options: { includeDetails?: boolean } = {}
  ): Promise<{
    logs: AdminAuditLogDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, logs } = await this.repo.searchAuditEntries(query);
    return {
      logs: logs.map((log) => toAdminAuditLogDto(log, options)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getRecentAuditLogs(
    limit: number,
    options: { includeDetails?: boolean } = {}
  ): Promise<AdminAuditLogDto[]> {
    const records = await this.repo.findRecentAuditEntries(limit);
    return records.map((record) => toAdminAuditLogDto(record, options));
  }
}

export const auditLogsService = new AuditLogsService();
