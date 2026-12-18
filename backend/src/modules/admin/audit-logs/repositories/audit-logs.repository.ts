import { AuditResult, type Prisma } from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListAuditLogsQuery } from "../validations/audit-logs.validation.js";

export class AuditLogsRepository {
  createAuditEntry(data: {
    adminId: string | null;
    action: string;
    targetType: string;
    targetId: string;
    reason: string;
    requestId: string;
    ipHash: string;
    beforeJson?: Prisma.InputJsonValue;
    afterJson?: Prisma.InputJsonValue;
    result: AuditResult;
  }) {
    return getPrisma().adminAuditLog.create({ data });
  }

  async searchAuditEntries(query: ListAuditLogsQuery) {
    const prisma = getPrisma();
    const where: Prisma.AdminAuditLogWhereInput = {
      ...(query.action
        ? { action: { contains: query.action, mode: "insensitive" } }
        : {}),
      ...(query.targetType ? { targetType: query.targetType } : {}),
      ...(query.result ? { result: query.result as AuditResult } : {}),
    };

    const [total, logs] = await Promise.all([
      prisma.adminAuditLog.count({ where }),
      prisma.adminAuditLog.findMany({
        where,
        include: {
          admin: {
            select: {
              id: true,
              displayName: true,
              role: { select: { code: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return { total, logs };
  }
}

export const auditLogsRepository = new AuditLogsRepository();
