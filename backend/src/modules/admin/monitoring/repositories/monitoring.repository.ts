import { getPrisma } from "../../../../database/prisma-client.js";

export class AdminMonitoringRepository {
  async pingDatabase(): Promise<void> {
    await getPrisma().$queryRaw`SELECT 1`;
  }

  findRequestLogsSince(since: Date) {
    return getPrisma().apiRequestMetricLog.findMany({
      where: { createdAt: { gte: since } },
      select: { durationMs: true, statusCode: true },
    });
  }

  groupSyncOperationsByStatus() {
    return getPrisma().syncOperation.groupBy({
      by: ["status"],
      _count: { _all: true },
    });
  }

  findFailedSyncOperations(take: number) {
    return getPrisma().syncOperation.findMany({
      where: { status: { in: ["FAILED", "CONFLICT"] } },
      select: {
        id: true,
        farmId: true,
        entityType: true,
        operation: true,
        status: true,
        errorMessage: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  aggregateAttachments() {
    return getPrisma().attachment.aggregate({
      _sum: { sizeBytes: true },
      _count: { id: true },
    });
  }

  findLatestBackup() {
    return getPrisma().backupRecord.findFirst({
      orderBy: { createdAt: "desc" },
    });
  }
}

export const adminMonitoringRepository = new AdminMonitoringRepository();
