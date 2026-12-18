import { Router } from "express";
import { z } from "zod";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { validateBody } from "../../../common/validation/validate.js";
import { getPrisma } from "../../../database/prisma-client.js";
import { writeAdminAuditLog } from "../audit-logs/audit-writer.js";
const UpsertFeatureFlagSchema = z.object({
    key: z.string().min(2).max(80),
    name: z.string().min(2).max(120),
    description: z.string().max(300).default(""),
    enabled: z.boolean(),
    rolloutPercent: z.number().int().min(0).max(100).default(100),
    targetEnv: z.string().max(40).default("production"),
    reason: z.string().min(4).max(300),
});
const UpsertConfigSchema = z.object({
    key: z.string().min(2).max(80),
    category: z.string().max(60).default("GENERAL"),
    valueJson: z.record(z.string(), z.unknown()),
    description: z.string().max(300).default(""),
    minAndroidVersion: z.string().max(30).default("1.0.0"),
    reason: z.string().min(4).max(300),
});
export function createAdminConfigurationRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.use(requireAdminPermission("admin.config.manage"));
    router.get("/flags", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const flags = await prisma.featureFlag.findMany({ orderBy: { key: "asc" } });
            res.status(200).json({ flags, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.put("/flags", validateBody(UpsertFeatureFlagSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const { reason, ...flagData } = req.body;
            const existing = await prisma.featureFlag.findUnique({
                where: { key: flagData.key },
            });
            const flag = await prisma.featureFlag.upsert({
                where: { key: flagData.key },
                update: { ...flagData, updatedByAdminId: req.adminUser.id },
                create: { ...flagData, updatedByAdminId: req.adminUser.id },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "FEATURE_FLAG_UPDATED",
                targetType: "feature_flag",
                targetId: flag.id,
                reason,
                requestId: req.requestId,
                ip: req.ip,
                before: existing
                    ? { enabled: existing.enabled, rolloutPercent: existing.rolloutPercent }
                    : undefined,
                after: { enabled: flag.enabled, rolloutPercent: flag.rolloutPercent },
            });
            res.status(200).json({ flag, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/settings", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const configs = await prisma.appConfiguration.findMany({
                orderBy: { key: "asc" },
            });
            res.status(200).json({ configurations: configs, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.put("/settings", validateBody(UpsertConfigSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const { reason, valueJson, ...rest } = req.body;
            const existing = await prisma.appConfiguration.findUnique({
                where: { key: rest.key },
            });
            const config = await prisma.appConfiguration.upsert({
                where: { key: rest.key },
                update: {
                    ...rest,
                    valueJson: valueJson,
                    updatedByAdminId: req.adminUser.id,
                },
                create: {
                    ...rest,
                    valueJson: valueJson,
                    updatedByAdminId: req.adminUser.id,
                },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "APP_CONFIG_UPDATED",
                targetType: "app_configuration",
                targetId: config.id,
                reason,
                requestId: req.requestId,
                ip: req.ip,
                before: existing ? { valueJson: existing.valueJson } : undefined,
                after: { valueJson: config.valueJson },
            });
            res.status(200).json({ configuration: config, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=configuration.routes.js.map