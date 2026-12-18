import { Router } from "express";
import { z } from "zod";
import { env } from "../../../config/env.js";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { validateBody } from "../../../common/validation/validate.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { getPrisma } from "../../../database/prisma-client.js";
import { writeAdminAuditLog } from "../audit-logs/audit-writer.js";
const UpsertSpeciesSchema = z.object({
    code: z.string().min(2).max(40).toUpperCase(),
    nameBn: z.string().min(1).max(100),
    nameEn: z.string().min(1).max(100),
    scientificName: z.string().min(2).max(140),
    category: z.enum(["CARP", "CATFISH", "TILAPIA", "SMALL_INDIGENOUS", "OTHER"]),
    referencePhMin: z.number().min(0).max(14).optional(),
    referencePhMax: z.number().min(0).max(14).optional(),
    referenceDoMinMgL: z.number().min(0).max(20).optional(),
    advisoryNotesBn: z.string().max(500).default(""),
    advisorySource: z.string().min(3).max(200),
    isPublished: z.boolean().default(true),
});
const CreateAnnouncementSchema = z.object({
    titleBn: z.string().min(2).max(160),
    titleEn: z.string().min(2).max(160),
    bodyBn: z.string().min(4).max(2000),
    bodyEn: z.string().min(4).max(2000),
    category: z.string().max(60).default("ADVISORY"),
    audienceRole: z.string().max(40).default("ALL"),
    isPublished: z.boolean().default(false),
});
const CreateCampaignSchema = z.object({
    titleBn: z.string().min(2).max(160),
    titleEn: z.string().min(2).max(160),
    bodyBn: z.string().min(4).max(1000),
    bodyEn: z.string().min(4).max(1000),
    targetRole: z.string().max(40).default("ALL"),
    targetDistrict: z.string().max(80).optional(),
    targetPlan: z.string().max(40).optional(),
});
export function createAdminContentRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.use(requireAdminPermission("admin.content.manage"));
    router.get("/species", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const species = await prisma.species.findMany({ orderBy: { nameEn: "asc" } });
            res.status(200).json({ species, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/species", validateBody(UpsertSpeciesSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const body = req.body;
            const species = await prisma.species.upsert({
                where: { code: body.code },
                update: {
                    ...body,
                    category: body.category,
                    updatedByAdminId: req.adminUser.id,
                },
                create: {
                    ...body,
                    category: body.category,
                    updatedByAdminId: req.adminUser.id,
                },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "SPECIES_CATALOG_UPSERTED",
                targetType: "species",
                targetId: species.id,
                reason: `Updated species ${species.code}`,
                requestId: req.requestId,
                ip: req.ip,
                after: { code: species.code, isPublished: species.isPublished },
            });
            res.status(201).json({ species, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/announcements", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const announcements = await prisma.announcement.findMany({
                orderBy: { createdAt: "desc" },
                take: 50,
            });
            res.status(200).json({ announcements, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/announcements", validateBody(CreateAnnouncementSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const body = req.body;
            const announcement = await prisma.announcement.create({
                data: {
                    ...body,
                    publishAt: body.isPublished ? new Date() : null,
                    createdByAdminId: req.adminUser.id,
                },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "ANNOUNCEMENT_CREATED",
                targetType: "announcement",
                targetId: announcement.id,
                reason: "Published/drafted platform advisory",
                requestId: req.requestId,
                ip: req.ip,
                after: { titleEn: announcement.titleEn, isPublished: announcement.isPublished },
            });
            res.status(201).json({ announcement, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/campaigns", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const campaigns = await prisma.notificationCampaign.findMany({
                orderBy: { createdAt: "desc" },
                take: 50,
            });
            res.status(200).json({ campaigns, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/campaigns", validateBody(CreateCampaignSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const body = req.body;
            const campaign = await prisma.notificationCampaign.create({
                data: {
                    ...body,
                    pushStatus: env.integrations.fcmConfigured ? "READY" : "NOT_CONFIGURED",
                    createdByAdminId: req.adminUser.id,
                },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "CAMPAIGN_CREATED",
                targetType: "notification_campaign",
                targetId: campaign.id,
                reason: "Notification campaign created",
                requestId: req.requestId,
                ip: req.ip,
            });
            res.status(201).json({ campaign, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/campaigns/:campaignId/dispatch", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const campaignId = getUuidParam(req, "campaignId");
            const campaign = await prisma.notificationCampaign.findUniqueOrThrow({
                where: { id: campaignId },
            });
            const targetUsers = await prisma.user.findMany({
                where: { status: "ACTIVE" },
                select: { id: true },
                take: 500,
            });
            const fcmReady = env.integrations.fcmConfigured;
            const updated = await prisma.$transaction(async (tx) => {
                if (targetUsers.length > 0) {
                    await tx.notification.createMany({
                        data: targetUsers.map((u) => ({
                            userId: u.id,
                            targetRole: campaign.targetRole.toLowerCase(),
                            tone: "info",
                            titleBn: campaign.titleBn,
                            bodyBn: campaign.bodyBn,
                            campaignId: campaign.id,
                        })),
                    });
                }
                return tx.notificationCampaign.update({
                    where: { id: campaignId },
                    data: {
                        status: (fcmReady
                            ? "SENT"
                            : "PARTIAL_NOT_CONFIGURED"),
                        sentAt: new Date(),
                        inAppDeliveredCount: targetUsers.length,
                        pushStatus: fcmReady ? "SENT" : "NOT_CONFIGURED",
                    },
                });
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "CAMPAIGN_DISPATCHED",
                targetType: "notification_campaign",
                targetId: campaignId,
                reason: `Dispatched in-app notifications (FCM=${fcmReady ? "SENT" : "NOT_CONFIGURED"})`,
                requestId: req.requestId,
                ip: req.ip,
                after: {
                    inAppDeliveredCount: updated.inAppDeliveredCount,
                    pushStatus: updated.pushStatus,
                },
            });
            res.status(200).json({ campaign: updated, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=content.routes.js.map