import { env } from "../../../../config/env.js";
import { evaluateBackupEvidence } from "../../../../common/domain/backup-evidence.js";
import { redactSensitiveText } from "../../../../common/security/redact-text.js";
import type { DatabaseProbeResult } from "../../../../database/repositories/database-health.repository.js";
import type { AdminMonitoringOverviewDto } from "../dto/monitoring.dto.js";
import {
  adminMonitoringRepository,
  type AdminMonitoringRepository,
} from "../repositories/monitoring.repository.js";
import type { MonitoringOverviewQuery } from "../validations/monitoring.validation.js";

const HOUR_MS = 60 * 60 * 1000;
const FAILED_SYNC_LIMIT = 25;
const DB_PROBE_TIMEOUT_MS = 2_000;

export interface MonitoringIntegrationConfig {
  smsOtpConfigured: boolean;
  objectStorageConfigured: boolean;
  fcmConfigured: boolean;
  sentryConfigured: boolean;
  playVitalsConfigured: boolean;
  cloudBackupConfigured: boolean;
}

type BackupRecordRow = NonNullable<
  Awaited<ReturnType<AdminMonitoringRepository["findLatestBackup"]>>
>;

function defaultIntegrationConfig(): MonitoringIntegrationConfig {
  return { ...env.integrations };
}

export class AdminMonitoringService {
  constructor(
    private readonly repo: AdminMonitoringRepository = adminMonitoringRepository,
    private readonly integrations: MonitoringIntegrationConfig = defaultIntegrationConfig()
  ) {}

  async getOverview(
    query: MonitoringOverviewQuery
  ): Promise<AdminMonitoringOverviewDto> {
    const windowHours = query.hours;
    const until = new Date();
    const since = new Date(until.getTime() - windowHours * HOUR_MS);

    const dbProbe = await this.safeProbeDatabase();
    if (!dbProbe.ok) {
      return this.buildDatabaseUnavailableOverview(windowHours, until);
    }

    const [
      apiResult,
      syncResult,
      failedResult,
      attachmentResult,
      backupResult,
      notificationResult,
      campaignResult,
    ] = await Promise.allSettled([
      this.repo.aggregateRequestMetrics(since, until),
      this.repo.getSyncQueueStatusCounts(since, until),
      this.repo.findFailedSyncOperations(FAILED_SYNC_LIMIT),
      this.repo.aggregateAttachments(),
      this.repo.findLatestBackup(),
      this.repo.aggregateNotificationDelivery(since, until),
      this.repo.aggregateCampaignDelivery(since, until),
    ]);

    const degradedComponents: string[] = [];
    const unwrap = <T>(
      result: PromiseSettledResult<T>,
      component: string
    ): T | null => {
      if (result.status === "fulfilled") {
        return result.value;
      }
      degradedComponents.push(component);
      return null;
    };

    const apiMetrics = unwrap(apiResult, "apiRequestMetrics");
    const syncCounts = unwrap(syncResult, "syncQueue");
    const failedSyncRecords = unwrap(failedResult, "failedSynchronization");
    const attachmentStats = unwrap(attachmentResult, "storageUsage");
    const latestBackup = unwrap(backupResult, "backupStatus");
    const notificationAggregate = unwrap(
      notificationResult,
      "notificationDelivery"
    );
    const campaignRows = unwrap(campaignResult, "notificationCampaigns");

    const countSync = (
      status: string,
      field: "lifetimeCount" | "windowCount"
    ): number =>
      Number(syncCounts?.find((row) => row.status === status)?.[field] ?? 0);

    const sampleCount = apiMetrics?.sampleCount ?? 0;
    const errorRatePct =
      apiMetrics && sampleCount > 0
        ? Number(((apiMetrics.serverError5xx / sampleCount) * 100).toFixed(2))
        : null;

    const apiLatency: AdminMonitoringOverviewDto["apiLatency"] = apiMetrics
      ? sampleCount > 0
        ? {
            status: "MEASURED",
            sampleCount,
            avgMs:
              apiMetrics.avgMs === null ? null : Math.round(apiMetrics.avgMs),
            p95Ms:
              apiMetrics.p95Ms === null ? null : Math.round(apiMetrics.p95Ms),
          }
        : {
            status: "NO_SAMPLES_IN_WINDOW",
            sampleCount: 0,
            avgMs: null,
            p95Ms: null,
          }
      : {
          status: "UNAVAILABLE",
          sampleCount: 0,
          avgMs: null,
          p95Ms: null,
        };

    const apiErrorRate: AdminMonitoringOverviewDto["apiErrorRate"] = apiMetrics
      ? sampleCount > 0
        ? {
            status: "MEASURED",
            totalRequests: sampleCount,
            serverError5xx: apiMetrics.serverError5xx,
            clientError4xx: apiMetrics.clientError4xx,
            errorRatePct,
          }
        : {
            status: "NO_SAMPLES_IN_WINDOW",
            totalRequests: 0,
            serverError5xx: 0,
            clientError4xx: 0,
            errorRatePct: null,
          }
      : {
          status: "UNAVAILABLE",
          totalRequests: 0,
          serverError5xx: 0,
          clientError4xx: 0,
          errorRatePct: null,
        };

    const inAppTotal = notificationAggregate?.totalInWindow ?? 0;
    const inAppRead = notificationAggregate?.readInWindow ?? 0;
    const byStatus: Record<string, number> = {};
    const pushStatusCounts: Record<string, number> = {};
    let campaignTotal = 0;
    let inAppDeliveredTotal = 0;
    for (const row of campaignRows ?? []) {
      campaignTotal += row.count;
      byStatus[row.status] = (byStatus[row.status] ?? 0) + row.count;
      pushStatusCounts[row.pushStatus] =
        (pushStatusCounts[row.pushStatus] ?? 0) + row.count;
      inAppDeliveredTotal += row.inAppDelivered;
    }

    const notificationAvailable =
      notificationAggregate !== null && campaignRows !== null;
    const systemErrorsAvailable = apiMetrics !== null && syncCounts !== null;

    return {
      status: degradedComponents.length === 0 ? "HEALTHY" : "DEGRADED",
      generatedAt: until.toISOString(),
      degradedComponents,
      windowHours,
      apiHealth: this.apiHealth(),
      apiLatency,
      apiErrorRate,
      databaseHealth: {
        status: "HEALTHY",
        pingLatencyMs: Math.max(1, dbProbe.latencyMs ?? 1),
      },
      syncQueue: {
        appliedTotal: countSync("APPLIED", "lifetimeCount"),
        failedTotal: countSync("FAILED", "lifetimeCount"),
        conflictTotal: countSync("CONFLICT", "lifetimeCount"),
        appliedInWindow: countSync("APPLIED", "windowCount"),
        failedInWindow: countSync("FAILED", "windowCount"),
        conflictInWindow: countSync("CONFLICT", "windowCount"),
      },
      failedSynchronization: (failedSyncRecords ?? []).map((record) => ({
        ...record,
        errorMessage: redactSensitiveText(record.errorMessage),
      })),
      backupStatus: this.resolveBackupStatus(
        latestBackup,
        backupResult.status === "fulfilled"
      ),
      storageUsage: attachmentStats
        ? {
            attachmentCount: attachmentStats._count.id,
            attachmentBytes: Number(attachmentStats._sum.sizeBytes ?? 0n),
            objectStorageProvider: this.integrations.objectStorageConfigured
              ? "CONFIGURED"
              : "NOT_CONFIGURED",
          }
        : {
            attachmentCount: 0,
            attachmentBytes: 0,
            objectStorageProvider: this.integrations.objectStorageConfigured
              ? "CONFIGURED"
              : "NOT_CONFIGURED",
          },
      notificationDelivery: {
        status: !notificationAvailable
          ? "UNAVAILABLE"
          : inAppTotal === 0 && campaignTotal === 0
            ? "NO_DATA_IN_WINDOW"
            : "MEASURED",
        inApp: {
          totalInWindow: inAppTotal,
          readInWindow: inAppRead,
          unreadInWindow: Math.max(0, inAppTotal - inAppRead),
          readRatePct:
            inAppTotal > 0
              ? Number(((inAppRead / inAppTotal) * 100).toFixed(2))
              : null,
        },
        campaigns: {
          totalInWindow: campaignTotal,
          byStatus,
          inAppDeliveredTotalInWindow: inAppDeliveredTotal,
          pushStatusCounts,
        },
        pushProvider: {
          status: this.integrations.fcmConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
          verification: "CONFIGURATION_ONLY",
        },
      },
      backgroundJobs: this.backgroundJobs(),
      integrationHealth: this.integrationHealth(),
      systemErrors: {
        status: systemErrorsAvailable ? "MEASURED" : "UNAVAILABLE",
        serverError5xxInWindow: apiMetrics?.serverError5xx ?? 0,
        failedSyncInWindow: countSync("FAILED", "windowCount"),
        conflictSyncInWindow: countSync("CONFLICT", "windowCount"),
        errorTracking: {
          status: this.integrations.sentryConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
          provider: "Sentry",
          verification: "CONFIGURATION_ONLY",
        },
      },
      crashFreeSessions: this.crashFreeSessions(),
      androidAnr: this.androidAnr(),
    };
  }

  private async safeProbeDatabase(): Promise<DatabaseProbeResult> {
    try {
      return await this.repo.probeDatabase(DB_PROBE_TIMEOUT_MS);
    } catch (err) {
      return {
        ok: false,
        latencyMs: null,
        error: err instanceof Error ? err.message : "Database probe failed.",
      };
    }
  }

  private buildDatabaseUnavailableOverview(
    windowHours: number,
    until: Date
  ): AdminMonitoringOverviewDto {
    return {
      status: "DEGRADED",
      generatedAt: until.toISOString(),
      degradedComponents: ["database"],
      windowHours,
      apiHealth: this.apiHealth(),
      apiLatency: {
        status: "UNAVAILABLE",
        sampleCount: 0,
        avgMs: null,
        p95Ms: null,
      },
      apiErrorRate: {
        status: "UNAVAILABLE",
        totalRequests: 0,
        serverError5xx: 0,
        clientError4xx: 0,
        errorRatePct: null,
      },
      databaseHealth: {
        status: "DOWN",
        pingLatencyMs: null,
      },
      syncQueue: {
        appliedTotal: 0,
        failedTotal: 0,
        conflictTotal: 0,
        appliedInWindow: 0,
        failedInWindow: 0,
        conflictInWindow: 0,
      },
      failedSynchronization: [],
      backupStatus: {
        status: "UNKNOWN",
        provider: "CLOUD_OBJECT_STORAGE",
        lastBackupAt: null,
        verified: false,
        verificationReasons: [
          "Backup state is unavailable while the database is unreachable.",
        ],
      },
      storageUsage: {
        attachmentCount: 0,
        attachmentBytes: 0,
        objectStorageProvider: this.integrations.objectStorageConfigured
          ? "CONFIGURED"
          : "NOT_CONFIGURED",
      },
      notificationDelivery: {
        status: "UNAVAILABLE",
        inApp: {
          totalInWindow: 0,
          readInWindow: 0,
          unreadInWindow: 0,
          readRatePct: null,
        },
        campaigns: {
          totalInWindow: 0,
          byStatus: {},
          inAppDeliveredTotalInWindow: 0,
          pushStatusCounts: {},
        },
        pushProvider: {
          status: this.integrations.fcmConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
          verification: "CONFIGURATION_ONLY",
        },
      },
      backgroundJobs: this.backgroundJobs(),
      integrationHealth: this.integrationHealth(),
      systemErrors: {
        status: "UNAVAILABLE",
        serverError5xxInWindow: 0,
        failedSyncInWindow: 0,
        conflictSyncInWindow: 0,
        errorTracking: {
          status: this.integrations.sentryConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
          provider: "Sentry",
          verification: "CONFIGURATION_ONLY",
        },
      },
      crashFreeSessions: this.crashFreeSessions(),
      androidAnr: this.androidAnr(),
    };
  }

  private resolveBackupStatus(
    latestBackup: BackupRecordRow | null,
    querySucceeded: boolean
  ): AdminMonitoringOverviewDto["backupStatus"] {
    if (!querySucceeded) {
      return {
        status: "UNKNOWN",
        provider: "CLOUD_OBJECT_STORAGE",
        lastBackupAt: null,
        verified: false,
        verificationReasons: ["Backup state query failed."],
      };
    }

    if (latestBackup) {
      const evaluation = evaluateBackupEvidence(latestBackup);
      return {
        status: evaluation.status,
        provider: latestBackup.provider,
        lastBackupAt: latestBackup.createdAt.toISOString(),
        verified: evaluation.verified,
        verificationReasons: evaluation.reasons,
      };
    }

    return {
      status: this.integrations.cloudBackupConfigured
        ? "NO_RUNS_RECORDED"
        : "NOT_CONFIGURED",
      provider: "CLOUD_OBJECT_STORAGE",
      lastBackupAt: null,
      verified: false,
      verificationReasons: [
        this.integrations.cloudBackupConfigured
          ? "No backup runs have been recorded."
          : "Backup provider is not configured; no backup was created.",
      ],
    };
  }

  private apiHealth(): AdminMonitoringOverviewDto["apiHealth"] {
    return {
      status: "UP",
      uptimeSeconds: Math.floor(process.uptime()),
      nodeEnv: env.nodeEnv,
    };
  }

  private backgroundJobs(): AdminMonitoringOverviewDto["backgroundJobs"] {
    return {
      status: "NOT_CONFIGURED",
      workerImplemented: false,
      queueImplemented: false,
      detail:
        "No background worker, scheduler or generic job queue is implemented. Mobile sync operations are reported separately under syncQueue.",
    };
  }

  private integrationHealth(): AdminMonitoringOverviewDto["integrationHealth"] {
    return {
      verification: "CONFIGURATION_ONLY",
      probed: false,
      providers: {
        smsOtp: {
          status: this.integrations.smsOtpConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
          requiredEnv: "SMS_OTP_PROVIDER_URL + SMS_OTP_API_KEY",
        },
        objectStorage: {
          status: this.integrations.objectStorageConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
          requiredEnv: "OBJECT_STORAGE_BUCKET + OBJECT_STORAGE_REGION",
        },
        fcm: {
          status: this.integrations.fcmConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
          requiredEnv: "FCM_SERVICE_ACCOUNT_JSON",
        },
        sentry: {
          status: this.integrations.sentryConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
          requiredEnv: "SENTRY_DSN",
        },
        playVitals: {
          status: this.integrations.playVitalsConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
          requiredEnv: "GOOGLE_PLAY_VITALS_CREDENTIALS",
        },
        cloudBackup: {
          status: this.integrations.cloudBackupConfigured
            ? "CONFIGURED"
            : "NOT_CONFIGURED",
          requiredEnv: "CLOUD_BACKUP_BUCKET",
        },
      },
    };
  }

  private crashFreeSessions(): AdminMonitoringOverviewDto["crashFreeSessions"] {
    return {
      status: this.integrations.sentryConfigured
        ? "CONFIGURED"
        : "NOT_CONFIGURED",
      provider: "Sentry / Crashlytics",
      value: null,
    };
  }

  private androidAnr(): AdminMonitoringOverviewDto["androidAnr"] {
    return {
      status: this.integrations.playVitalsConfigured
        ? "CONFIGURED"
        : "NOT_CONFIGURED",
      provider: "Google Play Android Vitals",
      value: null,
    };
  }
}

export const adminMonitoringService = new AdminMonitoringService();
