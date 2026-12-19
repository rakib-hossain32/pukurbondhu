import { getPrisma } from "../../../../database/prisma-client.js";
import {
  apiRequestMetricReadRepository,
  type ApiRequestMetricAggregate,
} from "../../../../database/repositories/request-metrics-read.repository.js";

export interface OverviewWindowParams {
  from: Date;
  to: Date;
  dayAgo: Date;
  thirtyDaysAgo: Date;
}

export interface UserOverviewCounts {
  registeredUsers: number;
  dailyActiveUsers: number;
  monthlyActiveUsers: number;
  newRegistrations: number;
}

export interface FarmOverviewCounts {
  activeFarms: number;
  registeredPonds: number;
  activeCultureCycles: number;
}

export interface SubscriptionOverviewCounts {
  activeSubscriptions: number;
  trialSubscriptions: number;
}

export interface MonitoringOverviewCounts {
  failedSyncCount: number;
  failedSyncCountInWindow: number;
  apiSampleCount: number;
  apiErrorCount: number;
}

export interface UserAnalyticsSeriesRow {
  date: string;
  registrations: number;
  activeUsers: number;
  activeSessions: number;
}

export interface FarmAnalyticsTotals {
  totalActiveFarms: number;
  totalActivePonds: number;
  totalActiveCycles: number;
}

export interface FarmDistrictCountRow {
  district: string;
  count: number;
}

export interface DailyCountRow {
  date: string;
  count: number;
}

export interface SubscriptionPlanCountRow {
  plan: string;
  count: number;
}

export interface SubscriptionStatusCountRow {
  status: string;
  count: number;
}

export interface SubscriptionCurrencySummaryRow {
  currency: string;
  subscriptionCount: number;
  activeSubscriptions: number;
  contractedMrr: string;
}

export interface SyncOperationSummaryRow {
  failedCount: number;
  conflictCount: number;
  failedLastHour: number;
  conflictLastHour: number;
}

export class AdminDashboardRepository {
  async pingDatabase(): Promise<void> {
    await getPrisma().$queryRaw`SELECT 1`;
  }

  async getUserOverviewCounts(
    params: OverviewWindowParams
  ): Promise<UserOverviewCounts> {
    const rows = await getPrisma().$queryRaw<UserOverviewCounts[]>`
      SELECT
        (SELECT COUNT(*)::int FROM "users" WHERE "status" <> 'DELETED') AS "registeredUsers",
        (
          SELECT COUNT(*)::int
          FROM "users"
          WHERE "status" = 'ACTIVE'
            AND "lastActiveAt" >= ${params.dayAgo}
            AND "lastActiveAt" <= ${params.to}
        ) AS "dailyActiveUsers",
        (
          SELECT COUNT(*)::int
          FROM "users"
          WHERE "status" = 'ACTIVE'
            AND "lastActiveAt" >= ${params.thirtyDaysAgo}
            AND "lastActiveAt" <= ${params.to}
        ) AS "monthlyActiveUsers",
        (
          SELECT COUNT(*)::int
          FROM "users"
          WHERE "createdAt" >= ${params.from}
            AND "createdAt" <= ${params.to}
        ) AS "newRegistrations"
    `;
    return rows[0] ?? {
      registeredUsers: 0,
      dailyActiveUsers: 0,
      monthlyActiveUsers: 0,
      newRegistrations: 0,
    };
  }

  async getFarmOverviewCounts(): Promise<FarmOverviewCounts> {
    const rows = await getPrisma().$queryRaw<FarmOverviewCounts[]>`
      SELECT
        (SELECT COUNT(*)::int FROM "farms" WHERE "status" = 'ACTIVE') AS "activeFarms",
        (SELECT COUNT(*)::int FROM "ponds" WHERE "status" = 'ACTIVE') AS "registeredPonds",
        (SELECT COUNT(*)::int FROM "culture_cycles" WHERE "status" = 'ACTIVE') AS "activeCultureCycles"
    `;
    return rows[0] ?? {
      activeFarms: 0,
      registeredPonds: 0,
      activeCultureCycles: 0,
    };
  }

  async getSubscriptionOverviewCounts(): Promise<SubscriptionOverviewCounts> {
    const rows = await getPrisma().$queryRaw<SubscriptionOverviewCounts[]>`
      SELECT
        (SELECT COUNT(*)::int FROM "subscriptions" WHERE "status" = 'ACTIVE') AS "activeSubscriptions",
        (SELECT COUNT(*)::int FROM "subscriptions" WHERE "status" = 'TRIALING') AS "trialSubscriptions"
    `;
    return rows[0] ?? {
      activeSubscriptions: 0,
      trialSubscriptions: 0,
    };
  }

  async getMonitoringOverviewCounts(
    from: Date,
    to: Date
  ): Promise<MonitoringOverviewCounts> {
    const rows = await getPrisma().$queryRaw<MonitoringOverviewCounts[]>`
      SELECT
        (
          SELECT COUNT(*)::int
          FROM "sync_operations"
          WHERE "status" IN ('FAILED', 'CONFLICT')
        ) AS "failedSyncCount",
        (
          SELECT COUNT(*)::int
          FROM "sync_operations"
          WHERE "status" IN ('FAILED', 'CONFLICT')
            AND "createdAt" >= ${from}
            AND "createdAt" <= ${to}
        ) AS "failedSyncCountInWindow",
        (
          SELECT COUNT(*)::int
          FROM "api_request_metric_logs"
          WHERE "createdAt" >= ${from}
            AND "createdAt" <= ${to}
        ) AS "apiSampleCount",
        (
          SELECT COUNT(*)::int
          FROM "api_request_metric_logs"
          WHERE "createdAt" >= ${from}
            AND "createdAt" <= ${to}
            AND "statusCode" >= 500
        ) AS "apiErrorCount"
    `;
    return rows[0] ?? {
      failedSyncCount: 0,
      failedSyncCountInWindow: 0,
      apiSampleCount: 0,
      apiErrorCount: 0,
    };
  }

  async getUserAnalyticsSeries(params: {
    from: Date;
    to: Date;
    timezone: string;
  }): Promise<UserAnalyticsSeriesRow[]> {
    return getPrisma().$queryRaw<UserAnalyticsSeriesRow[]>`
      WITH registrations AS (
        SELECT
          to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${params.timezone}, 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS count
        FROM "users"
        WHERE "createdAt" >= ${params.from}
          AND "createdAt" <= ${params.to}
        GROUP BY 1
      ),
      active_users AS (
        SELECT
          to_char(("lastActiveAt" AT TIME ZONE 'UTC') AT TIME ZONE ${params.timezone}, 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS count
        FROM "users"
        WHERE "status" = 'ACTIVE'
          AND "lastActiveAt" >= ${params.from}
          AND "lastActiveAt" <= ${params.to}
        GROUP BY 1
      ),
      active_sessions AS (
        SELECT
          to_char(("lastSeenAt" AT TIME ZONE 'UTC') AT TIME ZONE ${params.timezone}, 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS count
        FROM "user_sessions" AS s
        JOIN "users" AS u ON u."id" = s."userId"
        WHERE u."status" = 'ACTIVE'
          AND s."lastSeenAt" >= ${params.from}
          AND s."lastSeenAt" <= ${params.to}
        GROUP BY 1
      )
      SELECT
        COALESCE(r.day, au.day, asess.day) AS "date",
        COALESCE(r.count, 0)::int AS "registrations",
        COALESCE(au.count, 0)::int AS "activeUsers",
        COALESCE(asess.count, 0)::int AS "activeSessions"
      FROM registrations AS r
      FULL OUTER JOIN active_users AS au ON au.day = r.day
      FULL OUTER JOIN active_sessions AS asess ON asess.day = COALESCE(r.day, au.day)
      ORDER BY "date" ASC
      LIMIT 366
    `;
  }

  async countActiveUsers(): Promise<number> {
    const rows = await getPrisma().$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS "count"
      FROM "users"
      WHERE "status" = 'ACTIVE'
    `;
    return Number(rows[0]?.count ?? 0);
  }

  async getFarmAnalyticsTotals(): Promise<FarmAnalyticsTotals> {
    const rows = await getPrisma().$queryRaw<FarmAnalyticsTotals[]>`
      SELECT
        (SELECT COUNT(*)::int FROM "farms" WHERE "status" = 'ACTIVE') AS "totalActiveFarms",
        (SELECT COUNT(*)::int FROM "ponds" WHERE "status" = 'ACTIVE') AS "totalActivePonds",
        (SELECT COUNT(*)::int FROM "culture_cycles" WHERE "status" = 'ACTIVE') AS "totalActiveCycles"
    `;
    return rows[0] ?? {
      totalActiveFarms: 0,
      totalActivePonds: 0,
      totalActiveCycles: 0,
    };
  }

  async getActiveFarmsByDistrict(
    limit = 100
  ): Promise<FarmDistrictCountRow[]> {
    return getPrisma().$queryRaw<FarmDistrictCountRow[]>`
      SELECT
        "districtBn" AS "district",
        COUNT(*)::int AS "count"
      FROM "farms"
      WHERE "status" = 'ACTIVE'
      GROUP BY "districtBn"
      ORDER BY "count" DESC, "district" ASC
      LIMIT ${limit}
    `;
  }

  async getActiveFarmRegistrationsSeries(params: {
    from: Date;
    to: Date;
    timezone: string;
  }): Promise<DailyCountRow[]> {
    return getPrisma().$queryRaw<DailyCountRow[]>`
      SELECT
        to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${params.timezone}, 'YYYY-MM-DD') AS "date",
        COUNT(*)::int AS "count"
      FROM "farms"
      WHERE "status" = 'ACTIVE'
        AND "createdAt" >= ${params.from}
        AND "createdAt" <= ${params.to}
      GROUP BY 1
      ORDER BY "date" ASC
      LIMIT 366
    `;
  }

  async countSubscriptionsByPlan(): Promise<SubscriptionPlanCountRow[]> {
    return getPrisma().$queryRaw<SubscriptionPlanCountRow[]>`
      SELECT
        "plan"::text AS "plan",
        COUNT(*)::int AS "count"
      FROM "subscriptions"
      GROUP BY "plan"
      ORDER BY "plan" ASC
    `;
  }

  async countSubscriptionsByStatus(): Promise<SubscriptionStatusCountRow[]> {
    return getPrisma().$queryRaw<SubscriptionStatusCountRow[]>`
      SELECT
        "status"::text AS "status",
        COUNT(*)::int AS "count"
      FROM "subscriptions"
      GROUP BY "status"
      ORDER BY "status" ASC
    `;
  }

  async summarizeSubscriptionsByCurrency(): Promise<
    SubscriptionCurrencySummaryRow[]
  > {
    return getPrisma().$queryRaw<SubscriptionCurrencySummaryRow[]>`
      SELECT
        f."currency" AS "currency",
        COUNT(*)::int AS "subscriptionCount",
        (COUNT(*) FILTER (WHERE s."status" = 'ACTIVE'))::int AS "activeSubscriptions",
        (
          COALESCE(
            SUM(s."monthlyPriceBdt") FILTER (WHERE s."status" = 'ACTIVE'),
            0
          )
        )::text AS "contractedMrr"
      FROM "subscriptions" AS s
      JOIN "farms" AS f ON f."id" = s."farmId"
      GROUP BY f."currency"
      ORDER BY f."currency" ASC
    `;
  }

  async getSyncOperationSummary(
    since: Date,
    until: Date
  ): Promise<SyncOperationSummaryRow> {
    const rows = await getPrisma().$queryRaw<SyncOperationSummaryRow[]>`
      SELECT
        (COUNT(*) FILTER (WHERE "status" = 'FAILED'))::int AS "failedCount",
        (COUNT(*) FILTER (WHERE "status" = 'CONFLICT'))::int AS "conflictCount",
        (
          COUNT(*) FILTER (
            WHERE "status" = 'FAILED'
              AND "createdAt" >= ${since}
              AND "createdAt" <= ${until}
          )
        )::int AS "failedLastHour",
        (
          COUNT(*) FILTER (
            WHERE "status" = 'CONFLICT'
              AND "createdAt" >= ${since}
              AND "createdAt" <= ${until}
          )
        )::int AS "conflictLastHour"
      FROM "sync_operations"
      WHERE "status" IN ('FAILED', 'CONFLICT')
    `;
    return rows[0] ?? {
      failedCount: 0,
      conflictCount: 0,
      failedLastHour: 0,
      conflictLastHour: 0,
    };
  }

  aggregateRequestMetrics(
    from: Date,
    to: Date
  ): Promise<ApiRequestMetricAggregate> {
    return apiRequestMetricReadRepository.aggregateInRange(from, to);
  }

  findLatestBackup() {
    return getPrisma().backupRecord.findFirst({
      orderBy: { createdAt: "desc" },
    });
  }
}

export const adminDashboardRepository = new AdminDashboardRepository();
