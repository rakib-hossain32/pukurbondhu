import { env } from "../../../../config/env.js";
import type { AdminMonitoringOverviewDto } from "../dto/monitoring.dto.js";
import {
  adminMonitoringRepository,
  type AdminMonitoringRepository,
} from "../repositories/monitoring.repository.js";
import type { MonitoringOverviewQuery } from "../validations/monitoring.validation.js";

function computePercentile(values: number[], pct: number): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1)
  );
  return sorted[idx] ?? null;
}

export class AdminMonitoringService {
  constructor(
    private readonly repo: AdminMonitoringRepository = adminMonitoringRepository
  ) {}

  async getOverview(
    query: MonitoringOverviewQuery
  ): Promise<AdminMonitoringOverviewDto> {
    const windowHours = query.hours;
    const since = new Date(Date.now() - windowHours * 60 * 60 * 1000);

    const dbStart = process.hrtime.bigint();
    await this.repo.pingDatabase();
    const dbLatencyMs = Math.max(
      1,
      Math.round(Number(process.hrtime.bigint() - dbStart) / 1_000_000)
    );

    const [
      requestLogs,
      syncCounts,
      failedSyncRecords,
      attachmentStats,
      latestBackup,
    ] = await Promise.all([
      this.repo.findRequestLogsSince(since),
      this.repo.groupSyncOperationsByStatus(),
      this.repo.findFailedSyncOperations(25),
      this.repo.aggregateAttachments(),
      this.repo.findLatestBackup(),
    ]);

    const countSync = (status: string): number =>
      syncCounts.find((row) => row.status === status)?._count._all ?? 0;

    const durations = requestLogs.map((r) => r.durationMs);
    const server5xx = requestLogs.filter((r) => r.statusCode >= 500).length;
    const client4xx = requestLogs.filter(
      (r) => r.statusCode >= 400 && r.statusCode < 500
    ).length;

    return {
      windowHours,
      apiLatency:
        durations.length > 0
          ? {
              status: "MEASURED",
              sampleCount: durations.length,
              avgMs: Math.round(
                durations.reduce((s, d) => s + d, 0) / durations.length
              ),
              p95Ms: computePercentile(durations, 95),
            }
          : {
              status: "NO_SAMPLES_IN_WINDOW",
              sampleCount: 0,
              avgMs: null,
              p95Ms: null,
            },
      apiErrorRate:
        requestLogs.length > 0
          ? {
              status: "MEASURED",
              totalRequests: requestLogs.length,
              serverError5xx: server5xx,
              clientError4xx: client4xx,
              errorRatePct: Number(
                ((server5xx / requestLogs.length) * 100).toFixed(2)
              ),
            }
          : {
              status: "NO_SAMPLES_IN_WINDOW",
              totalRequests: 0,
              serverError5xx: 0,
              clientError4xx: 0,
              errorRatePct: null,
            },
      databaseHealth: {
        status: "HEALTHY",
        pingLatencyMs: dbLatencyMs,
      },
      syncQueue: {
        appliedTotal: countSync("APPLIED"),
        failedTotal: countSync("FAILED"),
        conflictTotal: countSync("CONFLICT"),
      },
      failedSynchronization: failedSyncRecords,
      backupStatus: latestBackup
        ? {
            status: latestBackup.status,
            provider: latestBackup.provider,
            lastBackupAt: latestBackup.createdAt.toISOString(),
          }
        : {
            status: env.integrations.cloudBackupConfigured
              ? "NO_RUNS_RECORDED"
              : "NOT_CONFIGURED",
            provider: "CLOUD_OBJECT_STORAGE",
            lastBackupAt: null,
          },
      storageUsage: {
        attachmentCount: attachmentStats._count.id,
        attachmentBytes: Number(attachmentStats._sum.sizeBytes ?? 0),
        objectStorageProvider: env.integrations.objectStorageConfigured
          ? "CONFIGURED"
          : "NOT_CONFIGURED",
      },
      crashFreeSessions: {
        status: env.integrations.sentryConfigured
          ? "CONFIGURED"
          : "NOT_CONFIGURED",
        provider: "Sentry / Crashlytics",
        value: null,
      },
      androidAnr: {
        status: env.integrations.playVitalsConfigured
          ? "CONFIGURED"
          : "NOT_CONFIGURED",
        provider: "Google Play Android Vitals",
        value: null,
      },
    };
  }
}

export const adminMonitoringService = new AdminMonitoringService();
