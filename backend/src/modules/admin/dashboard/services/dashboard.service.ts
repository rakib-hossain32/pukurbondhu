import { env } from "../../../../config/env.js";
import { evaluateBackupEvidence } from "../../../../common/domain/backup-evidence.js";
import {
  decimalStringToNumber,
  formatMinorUnits,
  parseDecimalToMinorUnits,
} from "../../../../common/domain/money.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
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
import { toDashboardWindowDto } from "../mappers/dashboard.mapper.js";
import {
  adminDashboardRepository,
  type AdminDashboardRepository,
} from "../repositories/dashboard.repository.js";
import {
  resolveDateWindow,
  resolveRecentActivitiesLimit,
} from "../validations/dashboard.validation.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MAX_DISTRICTS = 100;

export class AdminDashboardService {
  constructor(
    private readonly repo: AdminDashboardRepository = adminDashboardRepository,
    private readonly auditLogs: AuditLogsService = auditLogsService
  ) {}

  async getOverview(
    query: Record<string, unknown>,
    actor: AuthenticatedAdminUser
  ): Promise<AdminDashboardOverviewDto> {
    const window = resolveDateWindow(query);
    const dayAgo = new Date(window.to.getTime() - DAY_MS);
    const thirtyDaysAgo = new Date(window.to.getTime() - 30 * DAY_MS);

    const canReadUsers = actor.permissions.has("platform.users.read");
    const canReadFarms = actor.permissions.has("platform.farms.read");
    const canReadSubscriptions = actor.permissions.has(
      "platform.subscriptions.read"
    );
    const canReadMonitoring = actor.permissions.has(
      "platform.monitoring.read"
    );

    const [userCounts, farmCounts, subscriptionCounts, monitoringCounts] =
      await Promise.all([
        canReadUsers
          ? this.repo.getUserOverviewCounts({
              from: window.from,
              to: window.to,
              dayAgo,
              thirtyDaysAgo,
            })
          : Promise.resolve(null),
        canReadFarms
          ? this.repo.getFarmOverviewCounts()
          : Promise.resolve(null),
        canReadSubscriptions
          ? this.repo.getSubscriptionOverviewCounts()
          : Promise.resolve(null),
        canReadMonitoring
          ? this.repo.getMonitoringOverviewCounts(window.from, window.to)
          : Promise.resolve(null),
      ]);

    const metrics: AdminDashboardOverviewDto["metrics"] = {};
    if (canReadUsers && userCounts) {
      metrics.registeredUsers = Number(userCounts.registeredUsers);
      metrics.dailyActiveUsers = Number(userCounts.dailyActiveUsers);
      metrics.monthlyActiveUsers = Number(userCounts.monthlyActiveUsers);
      metrics.newRegistrations = Number(userCounts.newRegistrations);
    }
    if (canReadFarms && farmCounts) {
      metrics.activeFarms = Number(farmCounts.activeFarms);
      metrics.registeredPonds = Number(farmCounts.registeredPonds);
      metrics.activeCultureCycles = Number(farmCounts.activeCultureCycles);
    }
    if (canReadSubscriptions && subscriptionCounts) {
      metrics.activeSubscriptions = Number(
        subscriptionCounts.activeSubscriptions
      );
      metrics.trialSubscriptions = Number(subscriptionCounts.trialSubscriptions);
    }
    if (canReadMonitoring && monitoringCounts) {
      metrics.failedSyncCount = Number(monitoringCounts.failedSyncCount);
      metrics.failedSyncCountInWindow = Number(
        monitoringCounts.failedSyncCountInWindow
      );
      metrics.apiSampleCount = Number(monitoringCounts.apiSampleCount);
      metrics.apiErrorRatePct =
        monitoringCounts.apiSampleCount > 0
          ? Number(
              (
                (monitoringCounts.apiErrorCount /
                  monitoringCounts.apiSampleCount) *
                100
              ).toFixed(2)
            )
          : null;
    }

    const visibleMetricValues = Object.values(metrics).filter(
      (value): value is number => typeof value === "number"
    );

    return {
      window: toDashboardWindowDto(window),
      isEmpty:
        visibleMetricValues.length > 0 &&
        visibleMetricValues.every((value) => value === 0),
      metrics,
    };
  }

  async getUserAnalytics(
    query: Record<string, unknown>
  ): Promise<AdminUserAnalyticsDto> {
    const window = resolveDateWindow(query);
    const [seriesRows, totalActiveUsers] = await Promise.all([
      this.repo.getUserAnalyticsSeries({
        from: window.from,
        to: window.to,
        timezone: window.timezone,
      }),
      this.repo.countActiveUsers(),
    ]);

    return {
      window: toDashboardWindowDto(window),
      totalActiveUsers: Number(totalActiveUsers),
      isEmpty: seriesRows.length === 0,
      series: seriesRows.map((row) => ({
        date: row.date,
        registrations: Number(row.registrations),
        activeUsers: Number(row.activeUsers),
        activeSessions: Number(row.activeSessions),
      })),
    };
  }

  async getFarmAnalytics(
    query: Record<string, unknown>
  ): Promise<AdminFarmAnalyticsDto> {
    const window = resolveDateWindow(query);
    const [totals, byDistrict, registrationsSeries] = await Promise.all([
      this.repo.getFarmAnalyticsTotals(),
      this.repo.getActiveFarmsByDistrict(MAX_DISTRICTS),
      this.repo.getActiveFarmRegistrationsSeries({
        from: window.from,
        to: window.to,
        timezone: window.timezone,
      }),
    ]);

    const totalActiveFarms = Number(totals.totalActiveFarms);

    return {
      window: toDashboardWindowDto(window),
      totalActiveFarms,
      totalActivePonds: Number(totals.totalActivePonds),
      totalActiveCycles: Number(totals.totalActiveCycles),
      isEmpty: totalActiveFarms === 0,
      byDistrict: byDistrict.map((row) => ({
        district: row.district,
        count: Number(row.count),
      })),
      registrationsSeries: registrationsSeries.map((row) => ({
        date: row.date,
        count: Number(row.count),
      })),
    };
  }

  async getSubscriptionAnalytics(): Promise<AdminSubscriptionAnalyticsDto> {
    const [planRows, statusRows, currencyRows] = await Promise.all([
      this.repo.countSubscriptionsByPlan(),
      this.repo.countSubscriptionsByStatus(),
      this.repo.summarizeSubscriptionsByCurrency(),
    ]);

    const byPlan: Record<string, number> = {};
    for (const row of planRows) {
      byPlan[row.plan] = Number(row.count);
    }

    const byStatus: Record<string, number> = {};
    for (const row of statusRows) {
      byStatus[row.status] = Number(row.count);
    }

    const totalSubscriptions = statusRows.reduce(
      (sum, row) => sum + Number(row.count),
      0
    );

    const byCurrency = currencyRows.map((row) => ({
      currency: row.currency,
      subscriptionCount: Number(row.subscriptionCount),
      activeSubscriptions: Number(row.activeSubscriptions),
      contractedMrr: formatMinorUnits(
        parseDecimalToMinorUnits(row.contractedMrr)
      ),
    }));

    const singleCurrency =
      byCurrency.length === 1 ? (byCurrency[0]?.currency ?? null) : null;
    const contractedMrr =
      byCurrency.length === 1
        ? (byCurrency[0]?.contractedMrr ?? null)
        : null;

    const bdtCurrency = byCurrency.find((row) => row.currency === "BDT");
    const activeMrrBdtMinor = bdtCurrency
      ? parseDecimalToMinorUnits(bdtCurrency.contractedMrr)
      : 0n;
    const activeMrrBdt = decimalStringToNumber(
      formatMinorUnits(activeMrrBdtMinor)
    );

    return {
      totalSubscriptions,
      activeMrrBdt,
      currency: singleCurrency,
      contractedMrr,
      collectedRevenue: null,
      recognizedRevenue: null,
      revenueDataStatus: "NO_BILLING_LEDGER",
      isEmpty: totalSubscriptions === 0,
      byPlan,
      byStatus,
      byCurrency,
    };
  }

  async getSystemHealth(): Promise<AdminSystemHealthDto> {
    const dbStart = process.hrtime.bigint();
    await this.repo.pingDatabase();
    const dbLatencyMs = Math.max(
      1,
      Math.round(Number(process.hrtime.bigint() - dbStart) / 1_000_000)
    );

    const until = new Date();
    const oneHourAgo = new Date(until.getTime() - HOUR_MS);
    const [apiMetrics, syncSummary, latestBackup] = await Promise.all([
      this.repo.aggregateRequestMetrics(oneHourAgo, until),
      this.repo.getSyncOperationSummary(oneHourAgo, until),
      this.repo.findLatestBackup(),
    ]);

    const errorRatePct =
      apiMetrics.sampleCount > 0
        ? Number(
            ((apiMetrics.serverError5xx / apiMetrics.sampleCount) * 100).toFixed(
              2
            )
          )
        : null;

    return {
      database: { status: "HEALTHY", latencyMs: dbLatencyMs },
      api: {
        sampleCount: apiMetrics.sampleCount,
        errorRatePct,
        avgLatencyMs:
          apiMetrics.avgMs === null ? null : Math.round(apiMetrics.avgMs),
      },
      sync: {
        failedCount: Number(syncSummary.failedCount),
        conflictCount: Number(syncSummary.conflictCount),
        failedLastHour: Number(syncSummary.failedLastHour),
        conflictLastHour: Number(syncSummary.conflictLastHour),
      },
      backups: latestBackup
        ? {
            status: evaluateBackupEvidence(latestBackup).status,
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
    query: Record<string, unknown>,
    actor: AuthenticatedAdminUser
  ): Promise<AdminRecentActivitiesDto> {
    const limit = resolveRecentActivitiesLimit(query);
    const activities = await this.auditLogs.getRecentAuditLogs(limit, {
      includeDetails: actor.permissions.has("platform.audit.details.read"),
    });

    return {
      activities,
      isEmpty: activities.length === 0,
    };
  }
}

export const adminDashboardService = new AdminDashboardService();
