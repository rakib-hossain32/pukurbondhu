import {
  databaseHealthRepository,
  type DatabaseProbeResult,
} from "../../../../database/repositories/database-health.repository.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import {
  apiRequestMetricReadRepository,
  type ApiRequestMetricAggregate,
} from "../../../../database/repositories/request-metrics-read.repository.js";

export interface SyncQueueStatusRow {
  status: string;
  lifetimeCount: number;
  windowCount: number;
}

export interface NotificationDeliveryAggregate {
  totalInWindow: number;
  readInWindow: number;
}

export interface CampaignDeliveryRow {
  status: string;
  pushStatus: string;
  count: number;
  inAppDelivered: number;
}

export class AdminMonitoringRepository {
  probeDatabase(timeoutMs: number): Promise<DatabaseProbeResult> {
    return databaseHealthRepository.probe(timeoutMs);
  }

  async pingDatabase(): Promise<void> {
    await databaseHealthRepository.ping();
  }

  aggregateRequestMetrics(
    from: Date,
    to: Date
  ): Promise<ApiRequestMetricAggregate> {
    return apiRequestMetricReadRepository.aggregateInRange(from, to);
  }

  getSyncQueueStatusCounts(
    since: Date,
    until: Date
  ): Promise<SyncQueueStatusRow[]> {
    return getPrisma().$queryRaw<SyncQueueStatusRow[]>`
      SELECT
        "status"::text AS "status",
        COUNT(*)::int AS "lifetimeCount",
        (
          COUNT(*) FILTER (
            WHERE "createdAt" >= ${since} AND "createdAt" <= ${until}
          )
        )::int AS "windowCount"
      FROM "sync_operations"
      GROUP BY "status"
      ORDER BY "status" ASC
    `;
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

  async aggregateNotificationDelivery(
    since: Date,
    until: Date
  ): Promise<NotificationDeliveryAggregate> {
    const rows = await getPrisma().$queryRaw<
      Array<{ totalInWindow: number | string; readInWindow: number | string }>
    >`
      SELECT
        COUNT(*)::int AS "totalInWindow",
        (COUNT(*) FILTER (WHERE "readAt" IS NOT NULL))::int AS "readInWindow"
      FROM "notifications"
      WHERE "createdAt" >= ${since} AND "createdAt" <= ${until}
    `;
    const row = rows[0];
    return {
      totalInWindow: Number(row?.totalInWindow ?? 0),
      readInWindow: Number(row?.readInWindow ?? 0),
    };
  }

  async aggregateCampaignDelivery(
    since: Date,
    until: Date
  ): Promise<CampaignDeliveryRow[]> {
    const rows = await getPrisma().$queryRaw<
      Array<{
        status: string;
        pushStatus: string;
        count: number | string;
        inAppDelivered: bigint | number | string;
      }>
    >`
      SELECT
        "status"::text AS "status",
        "pushStatus" AS "pushStatus",
        COUNT(*)::int AS "count",
        COALESCE(SUM("inAppDeliveredCount"), 0)::bigint AS "inAppDelivered"
      FROM "notification_campaigns"
      WHERE "createdAt" >= ${since} AND "createdAt" <= ${until}
      GROUP BY "status", "pushStatus"
      ORDER BY "status" ASC, "pushStatus" ASC
    `;
    return rows.map((row) => ({
      status: row.status,
      pushStatus: row.pushStatus,
      count: Number(row.count ?? 0),
      inAppDelivered: Number(row.inAppDelivered ?? 0),
    }));
  }
}

export const adminMonitoringRepository = new AdminMonitoringRepository();
