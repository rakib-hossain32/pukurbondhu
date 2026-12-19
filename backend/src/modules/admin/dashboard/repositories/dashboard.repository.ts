import { getPrisma } from "../../../../database/prisma-client.js";

export class AdminDashboardRepository {
  async pingDatabase(): Promise<void> {
    await getPrisma().$queryRaw`SELECT 1`;
  }

  getOverviewData(params: {
    from: Date;
    to: Date;
    dayAgo: Date;
    thirtyDaysAgo: Date;
  }) {
    const prisma = getPrisma();
    return Promise.all([
      prisma.user.count({ where: { status: { not: "DELETED" } } }),
      prisma.farm.count({ where: { status: "ACTIVE" } }),
      prisma.pond.count({ where: { status: "ACTIVE" } }),
      prisma.cultureCycle.count({ where: { status: "ACTIVE" } }),
      prisma.subscription.count({ where: { status: "ACTIVE" } }),
      prisma.subscription.count({ where: { status: "TRIALING" } }),
      prisma.user.count({
        where: { status: "ACTIVE", lastActiveAt: { gte: params.dayAgo } },
      }),
      prisma.user.count({
        where: {
          status: "ACTIVE",
          lastActiveAt: { gte: params.thirtyDaysAgo },
        },
      }),
      prisma.user.count({
        where: { createdAt: { gte: params.from, lte: params.to } },
      }),
      prisma.syncOperation.count({
        where: { status: { in: ["FAILED", "CONFLICT"] } },
      }),
      prisma.apiRequestMetricLog.findMany({
        where: { createdAt: { gte: params.from, lte: params.to } },
        select: { statusCode: true, durationMs: true },
      }),
    ]);
  }

  findUsersCreatedInWindow(from: Date, to: Date) {
    return getPrisma().user.findMany({
      where: { createdAt: { gte: from, lte: to } },
      select: { createdAt: true, lastActiveAt: true },
    });
  }

  countActiveUsers() {
    return getPrisma().user.count({ where: { status: "ACTIVE" } });
  }

  getFarmAnalyticsData() {
    const prisma = getPrisma();
    return Promise.all([
      prisma.farm.findMany({
        where: { status: "ACTIVE" },
        select: { id: true, districtBn: true, createdAt: true },
      }),
      prisma.pond.count({ where: { status: "ACTIVE" } }),
      prisma.cultureCycle.count({ where: { status: "ACTIVE" } }),
    ]);
  }

  findAllSubscriptionsForAnalytics() {
    return getPrisma().subscription.findMany({
      select: { plan: true, status: true, monthlyPriceBdt: true },
    });
  }

  findRequestMetricsSince(since: Date) {
    return getPrisma().apiRequestMetricLog.findMany({
      where: { createdAt: { gte: since } },
      select: { statusCode: true, durationMs: true },
    });
  }

  countSyncOperations(status: "FAILED" | "CONFLICT") {
    return getPrisma().syncOperation.count({ where: { status } });
  }

  findLatestBackup() {
    return getPrisma().backupRecord.findFirst({
      orderBy: { createdAt: "desc" },
    });
  }

  findRecentAuditLogs(limit: number) {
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
}

export const adminDashboardRepository = new AdminDashboardRepository();
