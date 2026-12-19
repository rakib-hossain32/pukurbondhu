import { AuditResult, type Prisma } from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListAuditLogsQuery } from "../validations/audit-logs.validation.js";

function buildAuditLogWhere(
  query: ListAuditLogsQuery
): Prisma.AdminAuditLogWhereInput {
  const where: Prisma.AdminAuditLogWhereInput = {};

  if (query.action) {
    where.action = { contains: query.action, mode: "insensitive" };
  }
  if (query.targetType) {
    where.targetType = query.targetType;
  }
  if (query.targetId) {
    where.targetId = query.targetId;
  }
  if (query.adminId) {
    where.adminId = query.adminId;
  }
  if (query.requestId) {
    where.requestId = query.requestId;
  }
  if (query.reason) {
    where.reason = { contains: query.reason, mode: "insensitive" };
  }
  if (query.result) {
    where.result = query.result as AuditResult;
  }
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }

  return where;
}

export class AuditLogsRepository {
  findRecentAuditEntries(limit: number) {
    return getPrisma().adminAuditLog.findMany({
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
      take: limit,
    });
  }

  async searchAuditEntries(query: ListAuditLogsQuery) {
    const prisma = getPrisma();
    const where = buildAuditLogWhere(query);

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
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return { total, logs };
  }
}

export const auditLogsRepository = new AuditLogsRepository();
