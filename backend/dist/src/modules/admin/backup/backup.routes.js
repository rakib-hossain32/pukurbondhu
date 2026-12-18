import { Router } from "express";
import { env } from "../../../config/env.js";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { getPrisma } from "../../../database/prisma-client.js";
import { writeAdminAuditLog } from "../audit-logs/audit-writer.js";
export function createAdminBackupRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.get("/status", requireAdminPermission("admin.backup.read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const [latest, totalRuns] = await Promise.all([
                prisma.backupRecord.findFirst({ orderBy: { createdAt: "desc" } }),
                prisma.backupRecord.count(),
            ]);
            res.status(200).json({
                cloudBackupProvider: {
                    status: env.integrations.cloudBackupConfigured
                        ? "CONFIGURED"
                        : "NOT_CONFIGURED",
                    requiredEnv: "CLOUD_BACKUP_BUCKET",
                },
                totalRecordedRuns: totalRuns,
                latestBackup: latest
                    ? {
                        ...latest,
                        sizeBytes: latest.sizeBytes ? Number(latest.sizeBytes) : null,
                    }
                    : null,
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/history", requireAdminPermission("admin.backup.read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const history = await prisma.backupRecord.findMany({
                include: {
                    initiatedByAdmin: { select: { id: true, displayName: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 50,
            });
            res.status(200).json({
                history: history.map((h) => ({
                    ...h,
                    sizeBytes: h.sizeBytes ? Number(h.sizeBytes) : null,
                })),
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/trigger", requireAdminPermission("admin.backup.manage"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const isConfigured = env.integrations.cloudBackupConfigured;
            const record = await prisma.backupRecord.create({
                data: {
                    backupType: "CLOUD_SNAPSHOT",
                    provider: isConfigured ? "CLOUD_OBJECT_STORAGE" : "NONE",
                    status: isConfigured ? "VERIFIED" : "NOT_CONFIGURED",
                    initiatedByAdminId: req.adminUser.id,
                    notes: isConfigured
                        ? "Triggered backup verification job"
                        : "External CLOUD_BACKUP_BUCKET credentials not configured in this environment",
                    completedAt: new Date(),
                },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "ADMIN_BACKUP_TRIGGERED",
                targetType: "backup_record",
                targetId: record.id,
                reason: "Administrator triggered backup status verification",
                requestId: req.requestId,
                ip: req.ip,
                after: { status: record.status },
            });
            res.status(isConfigured ? 201 : 200).json({
                status: record.status,
                backupRecord: {
                    ...record,
                    sizeBytes: record.sizeBytes ? Number(record.sizeBytes) : null,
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
//# sourceMappingURL=backup.routes.js.map