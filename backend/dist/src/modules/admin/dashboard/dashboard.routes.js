import { Router } from "express";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { env } from "../../../config/env.js";
import { getPrisma } from "../../../database/prisma-client.js";
function parseDateWindow(query) {
    const daysNum = Number(query.days ?? 30);
    const days = Number.isFinite(daysNum) && daysNum >= 1 && daysNum <= 365
        ? Math.floor(daysNum)
        : 30;
    const to = typeof query.to === "string" && !Number.isNaN(Date.parse(query.to))
        ? new Date(query.to)
        : new Date();
    const from = typeof query.from === "string" && !Number.isNaN(Date.parse(query.from))
        ? new Date(query.from)
        : new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
    const timezone = typeof query.tz === "string" && query.tz.trim()
        ? query.tz.trim()
        : env.appTimezone;
    return { days, from, to, timezone };
}
function toLocalDateKey(date, timezone) {
    try {
        return new Intl.DateTimeFormat("en-CA", {
            timeZone: timezone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(date);
    }
    catch {
        return date.toISOString().slice(0, 10);
    }
}
export function createAdminDashboardRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.use(requireAdminPermission("admin.dashboard.read"));
    router.get("/overview", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const { from, to, days, timezone } = parseDateWindow(req.query);
            const dayAgo = new Date(to.getTime() - 24 * 60 * 60 * 1000);
            const thirtyDaysAgo = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
            const [registeredUsers, activeFarms, registeredPonds, activeCultureCycles, activeSubscriptions, trialSubscriptions, dau, mau, newRegistrations, failedSyncCount, recentMetrics,] = await Promise.all([
                prisma.user.count({ where: { status: { not: "DELETED" } } }),
                prisma.farm.count({ where: { status: "ACTIVE" } }),
                prisma.pond.count({ where: { status: "ACTIVE" } }),
                prisma.cultureCycle.count({ where: { status: "ACTIVE" } }),
                prisma.subscription.count({ where: { status: "ACTIVE" } }),
                prisma.subscription.count({ where: { status: "TRIALING" } }),
                prisma.user.count({
                    where: { status: "ACTIVE", lastActiveAt: { gte: dayAgo } },
                }),
                prisma.user.count({
                    where: { status: "ACTIVE", lastActiveAt: { gte: thirtyDaysAgo } },
                }),
                prisma.user.count({
                    where: { createdAt: { gte: from, lte: to } },
                }),
                prisma.syncOperation.count({
                    where: { status: { in: ["FAILED", "CONFLICT"] } },
                }),
                prisma.apiRequestMetricLog.findMany({
                    where: { createdAt: { gte: from, lte: to } },
                    select: { statusCode: true, durationMs: true },
                }),
            ]);
            const totalRequests = recentMetrics.length;
            const errorRequests = recentMetrics.filter((m) => m.statusCode >= 500).length;
            const apiErrorRatePct = totalRequests > 0
                ? Number(((errorRequests / totalRequests) * 100).toFixed(2))
                : null;
            res.status(200).json({
                window: { from: from.toISOString(), to: to.toISOString(), days, timezone },
                isEmpty: registeredUsers === 0 &&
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
                    dailyActiveUsers: dau,
                    monthlyActiveUsers: mau,
                    newRegistrations,
                    failedSyncCount,
                    apiErrorRatePct,
                    apiSampleCount: totalRequests,
                },
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/user-analytics", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const { from, to, days, timezone } = parseDateWindow(req.query);
            const [usersInWindow, allActiveUsers] = await Promise.all([
                prisma.user.findMany({
                    where: { createdAt: { gte: from, lte: to } },
                    select: { createdAt: true, lastActiveAt: true },
                }),
                prisma.user.count({ where: { status: "ACTIVE" } }),
            ]);
            const buckets = new Map();
            for (const u of usersInWindow) {
                const regDay = toLocalDateKey(u.createdAt, timezone);
                const cur = buckets.get(regDay) ?? { registrations: 0, activeSessions: 0 };
                cur.registrations += 1;
                buckets.set(regDay, cur);
                if (u.lastActiveAt && u.lastActiveAt >= from && u.lastActiveAt <= to) {
                    const actDay = toLocalDateKey(u.lastActiveAt, timezone);
                    const actCur = buckets.get(actDay) ?? { registrations: 0, activeSessions: 0 };
                    actCur.activeSessions += 1;
                    buckets.set(actDay, actCur);
                }
            }
            const series = Array.from(buckets.entries())
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([date, counts]) => ({ date, ...counts }));
            res.status(200).json({
                window: { from: from.toISOString(), to: to.toISOString(), days, timezone },
                totalActiveUsers: allActiveUsers,
                isEmpty: series.length === 0,
                series,
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/farm-analytics", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const { from, to, days, timezone } = parseDateWindow(req.query);
            const [farms, pondCount, activeCycles] = await Promise.all([
                prisma.farm.findMany({
                    where: { status: "ACTIVE" },
                    select: { id: true, districtBn: true, createdAt: true },
                }),
                prisma.pond.count({ where: { status: "ACTIVE" } }),
                prisma.cultureCycle.count({ where: { status: "ACTIVE" } }),
            ]);
            const byDistrictMap = new Map();
            const dailyNewFarmsMap = new Map();
            for (const f of farms) {
                byDistrictMap.set(f.districtBn, (byDistrictMap.get(f.districtBn) ?? 0) + 1);
                if (f.createdAt >= from && f.createdAt <= to) {
                    const key = toLocalDateKey(f.createdAt, timezone);
                    dailyNewFarmsMap.set(key, (dailyNewFarmsMap.get(key) ?? 0) + 1);
                }
            }
            res.status(200).json({
                window: { from: from.toISOString(), to: to.toISOString(), days, timezone },
                totalActiveFarms: farms.length,
                totalActivePonds: pondCount,
                totalActiveCycles: activeCycles,
                isEmpty: farms.length === 0,
                byDistrict: Array.from(byDistrictMap.entries()).map(([district, count]) => ({
                    district,
                    count,
                })),
                registrationsSeries: Array.from(dailyNewFarmsMap.entries())
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([date, count]) => ({ date, count })),
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/subscription-analytics", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const subscriptions = await prisma.subscription.findMany({
                select: { plan: true, status: true, monthlyPriceBdt: true },
            });
            const byPlan = {};
            const byStatus = {};
            let activeMrrBdt = 0;
            for (const sub of subscriptions) {
                byPlan[sub.plan] = (byPlan[sub.plan] ?? 0) + 1;
                byStatus[sub.status] = (byStatus[sub.status] ?? 0) + 1;
                if (sub.status === "ACTIVE") {
                    activeMrrBdt += Number(sub.monthlyPriceBdt);
                }
            }
            res.status(200).json({
                totalSubscriptions: subscriptions.length,
                activeMrrBdt: Number(activeMrrBdt.toFixed(2)),
                currency: "BDT",
                isEmpty: subscriptions.length === 0,
                byPlan,
                byStatus,
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/system-health", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const dbStart = process.hrtime.bigint();
            await prisma.$queryRaw `SELECT 1`;
            const dbLatencyMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - dbStart) / 1_000_000));
            const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
            const [metrics, syncFailed, syncConflict, latestBackup] = await Promise.all([
                prisma.apiRequestMetricLog.findMany({
                    where: { createdAt: { gte: oneHourAgo } },
                    select: { statusCode: true, durationMs: true },
                }),
                prisma.syncOperation.count({ where: { status: "FAILED" } }),
                prisma.syncOperation.count({ where: { status: "CONFLICT" } }),
                prisma.backupRecord.findFirst({ orderBy: { createdAt: "desc" } }),
            ]);
            const error5xx = metrics.filter((m) => m.statusCode >= 500).length;
            const errorRatePct = metrics.length > 0
                ? Number(((error5xx / metrics.length) * 100).toFixed(2))
                : null;
            res.status(200).json({
                database: { status: "HEALTHY", latencyMs: dbLatencyMs },
                api: {
                    sampleCount: metrics.length,
                    errorRatePct,
                    avgLatencyMs: metrics.length > 0
                        ? Math.round(metrics.reduce((s, m) => s + m.durationMs, 0) / metrics.length)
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
                    crashFreeSessions: { status: env.integrations.sentryConfigured ? "CONFIGURED" : "NOT_CONFIGURED" },
                    androidAnr: { status: env.integrations.playVitalsConfigured ? "CONFIGURED" : "NOT_CONFIGURED" },
                    cloudBackup: { status: env.integrations.cloudBackupConfigured ? "CONFIGURED" : "NOT_CONFIGURED" },
                },
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/recent-activities", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 10) || 10));
            const activities = await prisma.adminAuditLog.findMany({
                include: {
                    admin: { select: { id: true, displayName: true, role: { select: { code: true } } } },
                },
                orderBy: { createdAt: "desc" },
                take: limit,
            });
            res.status(200).json({
                activities,
                isEmpty: activities.length === 0,
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=dashboard.routes.js.map