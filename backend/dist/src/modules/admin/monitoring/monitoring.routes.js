import { Router } from "express";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { env } from "../../../config/env.js";
import { getPrisma } from "../../../database/prisma-client.js";
function computePercentile(values, pct) {
    if (values.length === 0) {
        return null;
    }
    const sorted = [...values].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
    return sorted[idx] ?? null;
}
export function createAdminMonitoringRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.use(requireAdminPermission("admin.monitoring.read"));
    router.get("/overview", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const windowHours = Math.min(168, Math.max(1, Number(req.query.hours ?? 24) || 24));
            const since = new Date(Date.now() - windowHours * 60 * 60 * 1000);
            const dbStart = process.hrtime.bigint();
            await prisma.$queryRaw `SELECT 1`;
            const dbLatencyMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - dbStart) / 1_000_000));
            const [requestLogs, syncApplied, syncFailed, syncConflict, failedSyncRecords, attachmentStats, latestBackup,] = await Promise.all([
                prisma.apiRequestMetricLog.findMany({
                    where: { createdAt: { gte: since } },
                    select: { durationMs: true, statusCode: true },
                }),
                prisma.syncOperation.count({ where: { status: "APPLIED" } }),
                prisma.syncOperation.count({ where: { status: "FAILED" } }),
                prisma.syncOperation.count({ where: { status: "CONFLICT" } }),
                prisma.syncOperation.findMany({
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
                    take: 25,
                }),
                prisma.attachment.aggregate({
                    _sum: { sizeBytes: true },
                    _count: { id: true },
                }),
                prisma.backupRecord.findFirst({ orderBy: { createdAt: "desc" } }),
            ]);
            const durations = requestLogs.map((r) => r.durationMs);
            const server5xx = requestLogs.filter((r) => r.statusCode >= 500).length;
            const client4xx = requestLogs.filter((r) => r.statusCode >= 400 && r.statusCode < 500).length;
            res.status(200).json({
                windowHours,
                apiLatency: durations.length > 0
                    ? {
                        status: "MEASURED",
                        sampleCount: durations.length,
                        avgMs: Math.round(durations.reduce((s, d) => s + d, 0) / durations.length),
                        p95Ms: computePercentile(durations, 95),
                    }
                    : { status: "NO_SAMPLES_IN_WINDOW", sampleCount: 0, avgMs: null, p95Ms: null },
                apiErrorRate: requestLogs.length > 0
                    ? {
                        status: "MEASURED",
                        totalRequests: requestLogs.length,
                        serverError5xx: server5xx,
                        clientError4xx: client4xx,
                        errorRatePct: Number(((server5xx / requestLogs.length) * 100).toFixed(2)),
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
                    appliedTotal: syncApplied,
                    failedTotal: syncFailed,
                    conflictTotal: syncConflict,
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
                    status: env.integrations.sentryConfigured ? "CONFIGURED" : "NOT_CONFIGURED",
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
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=monitoring.routes.js.map