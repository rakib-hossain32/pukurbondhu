import {
  AuditResult,
  type Prisma,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import { SECURITY_EVENT_ACTIONS } from "../domain/security-events.js";
import type { ListSecurityEventsQuery } from "../validations/staff.validation.js";

function buildSecurityEventWhere(
  query: ListSecurityEventsQuery
): Prisma.AdminAuditLogWhereInput {
  const where: Prisma.AdminAuditLogWhereInput = {
    action: query.action
      ? query.action
      : { in: [...SECURITY_EVENT_ACTIONS] },
  };

  if (query.result) {
    where.result = query.result as AuditResult;
  }
  if (query.adminId) {
    where.adminId = query.adminId;
  }
  if (query.targetType) {
    where.targetType = query.targetType;
  }
  if (query.targetId) {
    where.targetId = query.targetId;
  }
  if (query.requestId) {
    where.requestId = query.requestId;
  }
  if (query.reason) {
    where.reason = { contains: query.reason, mode: "insensitive" };
  }
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }

  return where;
}

export class AdminStaffSecurityEventsRepository {
  async searchSecurityEvents(query: ListSecurityEventsQuery) {
    const prisma = getPrisma();
    const where = buildSecurityEventWhere(query);

    const [total, events] = await Promise.all([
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

    return { total, events };
  }
}

export const adminStaffSecurityEventsRepository =
  new AdminStaffSecurityEventsRepository();
