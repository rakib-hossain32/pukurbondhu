import { env } from "../../../../config/env.js";
import {
  auditLogsService,
  type AuditLogsService,
} from "../../audit-logs/services/audit-logs.service.js";
import type {
  AdminDashboardOverviewDto,
  AdminFarmAnalyticsDto,
  AdminRecentActivitiesDto,
  AdminSubscriptionAnalyticsDto,
  AdminSystemHealthDto,
  AdminUserAnalyticsDto,
} from "../dto/dashboard.dto.js";
import {
  toDashboardWindowDto,
  toLocalDateKey,
} from "../mappers/dashboard.mapper.js";
import {
  adminDashboardRepository,
  type AdminDashboardRepository,
} from "../repositories/dashboard.repository.js";
import {
  resolveDateWindow,
  resolveRecentActivitiesLimit,
} from "../validations/dashboard.validation.js";

export class AdminDashboardService {
  constructor(
    private readonly repo: AdminDashboardRepository = adminDashboardRepository,
    private readonly auditLogs: AuditLogsService = auditLogsService
  ) {}

  async getOverview(
    query: Record<string, unknown>
  ): Promise<AdminDashboardOverviewDto> {
    const window = resolveDateWindow(query);
    const dayAgo = new Date(window.to.getTime() - 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(
      window.to.getTime() - 30 * 24 * 60 * 60 * 1000
    );

    const [
      registeredUsers,
      activeFarms,
      registeredPonds,
      activeCultureCycles,
      activeSubscriptions,
      trialSubscriptions,
      dailyActiveUsers,
      monthlyActiveUsers,
      newRegistrations,
      failedSyncCount,
      recentMetrics,
    ] = await this.repo.getOverviewData({
      from: window.from,
      to: window.to,
      dayAgo,
      thirtyDaysAgo,
    });

    const totalRequests = recentMetrics.length;
    const errorRequests = recentMetrics.filter(
      (m) => m.statusCode >= 500
    ).length;
    const apiErrorRatePct =
      totalRequests > 0
        ? Number(((errorRequests / totalRequests) * 100).toFixed(2))
        : null;

    return {
      window: toDashboardWindowDto(window),
      isEmpty:
        registeredUsers === 0 &&
        activeFarms === 0 &&
        registeredPonds === 0 &&
        activeSubscriptions === 0,
      metrics: {
        registeredUsers,
        activeFarms,
        registeredPonds,
        activeCultureCycles,
        activeSubscriptions,
        trialSubscriptions,
        dailyActiveUsers,
        monthlyActiveUsers,
        newRegistrations,
        failedSyncCount,
        apiErrorRatePct,
        apiSampleCount: totalRequests,
      },
    };
  }

  async getUserAnalytics(
    query: Record<string, unknown>
  ): Promise<AdminUserAnalyticsDto> {
    const window = resolveDateWindow(query);
    const [usersInWindow, totalActiveUsers] = await Promise.all([
      this.repo.findUsersCreatedInWindow(window.from, window.to),
      this.repo.countActiveUsers(),
    ]);

    const buckets = new Map<
      string,
      { registrations: number; activeSessions: number }
    >();
    for (const user of usersInWindow) {
      const regDay = toLocalDateKey(user.createdAt, window.timezone);
      const current = buckets.get(regDay) ?? {
        registrations: 0,
        activeSessions: 0,
      };
      current.registrations += 1;
      buckets.set(regDay, current);

      if (
        user.lastActiveAt &&
        user.lastActiveAt >= window.from &&
        user.lastActiveAt <= window.to
      ) {
        const actDay = toLocalDateKey(user.lastActiveAt, window.timezone);
        const actCurrent = buckets.get(actDay) ?? {
          registrations: 0,
          activeSessions: 0,
        };
        actCurrent.activeSessions += 1;
        buckets.set(actDay, actCurrent);
      }
    }

    const series = Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, counts]) => ({ date, ...counts }));

    return {
      window: toDashboardWindowDto(window),
      totalActiveUsers,
      isEmpty: series.length === 0,
      series,
    };
  }

  async getFarmAnalytics(
    query: Record<string, unknown>
  ): Promise<AdminFarmAnalyticsDto> {
    const window = resolveDateWindow(query);
    const [farms, pondCount, activeCycles] =
      await this.repo.getFarmAnalyticsData();

    const byDistrictMap = new Map<string, number>();
    const dailyNewFarmsMap = new Map<string, number>();

    for (const farm of farms) {
      byDistrictMap.set(
        farm.districtBn,
        (byDistrictMap.get(farm.districtBn) ?? 0) + 1
      );
      if (farm.createdAt >= window.from && farm.createdAt <= window.to) {
        const key = toLocalDateKey(farm.createdAt, window.timezone);
        dailyNewFarmsMap.set(key, (dailyNewFarmsMap.get(key) ?? 0) + 1);
      }
    }

    return {
      window: toDashboardWindowDto(window),
      totalActiveFarms: farms.length,
      totalActivePonds: pondCount,
      totalActiveCycles: activeCycles,
      isEmpty: farms.length === 0,
      byDistrict: Array.from(byDistrictMap.entries()).map(
        ([district, count]) => ({ district, count })
      ),
      registrationsSeries: Array.from(dailyNewFarmsMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count })),
    };
  }

  async getSubscriptionAnalytics(): Promise<AdminSubscriptionAnalyticsDto> {
    const subscriptions = await this.repo.findAllSubscriptionsForAnalytics();

    const byPlan: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    let activeMrrBdt = 0;

    for (const sub of subscriptions) {
      byPlan[sub.plan] = (byPlan[sub.plan] ?? 0) + 1;
      byStatus[sub.status] = (byStatus[sub.status] ?? 0) + 1;
      if (sub.status === "ACTIVE") {
        activeMrrBdt += Number(sub.monthlyPriceBdt);
      }
    }

    return {
      totalSubscriptions: subscriptions.length,
      activeMrrBdt: Number(activeMrrBdt.toFixed(2)),
      currency: "BDT",
      isEmpty: subscriptions.length === 0,
      byPlan,
      byStatus,
    };
  }

  async getSystemHealth(): Promise<AdminSystemHealthDto> {
    const dbStart = process.hrtime.bigint();
    await this.repo.pingDatabase();
    const dbLatencyMs = Math.max(
      1,
      Math.round(Number(process.hrtime.bigint() - dbStart) / 1_000_000)
    );

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const [metrics, syncFailed, syncConflict, latestBackup] =
      await Promise.all([
        this.repo.findRequestMetricsSince(oneHourAgo),
        this.repo.countSyncOperations("FAILED"),
        this.repo.countSyncOperations("CONFLICT"),
        this.repo.findLatestBackup(),
      ]);

    const error5xx = metrics.filter((m) => m.statusCode >= 500).length;
    const errorRatePct =
      metrics.length > 0
        ? Number(((error5xx / metrics.length) * 100).toFixed(2))
        : null;

    return {
      database: { status: "HEALTHY", latencyMs: dbLatencyMs },
      api: {
        sampleCount: metrics.length,
        errorRatePct,
        avgLatencyMs:
          metrics.length > 0
            ? Math.round(
                metrics.reduce((s, m) => s + m.durationMs, 0) /
                  metrics.length
              )
            : null,
      },
      sync: { failedCount: syncFailed, conflictCount: syncConflict },
      backups: latestBackup
        ? {
            status: latestBackup.status,
            lastBackupAt: latestBackup.createdAt.toISOString(),
          }
        : { status: "NOT_CONFIGURED", lastBackupAt: null },
      externalProviders: {
        crashFreeSessions: {
          status: env.integrations.sentryConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
        },
        androidAnr: {
          status: env.integrations.playVitalsConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
        },
        cloudBackup: {
          status: env.integrations.cloudBackupConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
        },
      },
    };
  }

  async getRecentActivities(
    query: Record<string, unknown>
  ): Promise<AdminRecentActivitiesDto> {
    const limit = resolveRecentActivitiesLimit(query);
    const activities = await this.auditLogs.getRecentAuditLogs(limit);

    return {
      activities,
      isEmpty: activities.length === 0,
    };
  }
}

export const adminDashboardService = new AdminDashboardService();
