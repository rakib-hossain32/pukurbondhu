import { Router } from "express";
import { z } from "zod";
import { FarmRole } from "../../../generated/prisma/client.js";
import { ConflictError } from "../../common/errors/app-error.js";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { runWithIdempotency } from "../../common/middleware/idempotency.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const CreateFarmSchema = z.object({
    nameBn: z.string().min(2).max(120),
    nameEn: z.string().min(2).max(120),
    districtBn: z.string().min(2).max(80),
    upazilaBn: z.string().min(2).max(80),
    addressBn: z.string().max(240).default(""),
    farmTypeBn: z.string().max(100).default("বাণিজ্যিক মিশ্র চাষ"),
    clientMutationId: z.string().min(4).max(100).optional(),
});
const UpdateFarmSchema = z.object({
    nameBn: z.string().min(2).max(120).optional(),
    nameEn: z.string().min(2).max(120).optional(),
    districtBn: z.string().min(2).max(80).optional(),
    upazilaBn: z.string().min(2).max(80).optional(),
    addressBn: z.string().max(240).optional(),
    status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
    baseVersion: z.number().int().positive().optional(),
});
export function createFarmsRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const userId = req.mobileUser.id;
            const farms = await prisma.farm.findMany({
                where: {
                    OR: [
                        { ownerUserId: userId },
                        {
                            members: {
                                some: { userId, inviteStatus: "ACCEPTED", status: "ACTIVE" },
                            },
                        },
                    ],
                },
                include: {
                    subscription: { select: { plan: true, status: true } },
                    _count: { select: { ponds: true } },
                },
                orderBy: { createdAt: "desc" },
            });
            res.status(200).json({ farms, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/", validateBody(CreateFarmSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const user = req.mobileUser;
            const body = req.body;
            const idempKey = req.header("idempotency-key") ?? body.clientMutationId;
            const out = await prisma.$transaction((tx) => runWithIdempotency(tx, {
                scopeKey: `farm_create:${user.id}`,
                idempotencyKey: idempKey,
                payload: body,
                execute: async () => {
                    const farm = await tx.farm.create({
                        data: {
                            ownerUserId: user.id,
                            nameBn: body.nameBn,
                            nameEn: body.nameEn,
                            districtBn: body.districtBn,
                            upazilaBn: body.upazilaBn,
                            addressBn: body.addressBn,
                            farmTypeBn: body.farmTypeBn,
                        },
                    });
                    await tx.farmMember.create({
                        data: {
                            farmId: farm.id,
                            userId: user.id,
                            nameBn: user.displayNameBn,
                            phone: user.phone,
                            role: FarmRole.OWNER,
                            inviteStatus: "ACCEPTED",
                        },
                    });
                    await tx.subscription.create({
                        data: {
                            farmId: farm.id,
                            plan: "TRIAL",
                            status: "TRIALING",
                            monthlyPriceBdt: 0,
                        },
                    });
                    await tx.auditEvent.create({
                        data: {
                            farmId: farm.id,
                            entityType: "FARM",
                            entityId: farm.id,
                            actionBn: "নতুন খামার তৈরি",
                            actorUserId: user.id,
                            actorNameBn: user.displayNameBn,
                            reasonBn: "Farm created",
                            nextJson: farm,
                            requestId: req.requestId,
                        },
                    });
                    return { statusCode: 201, body: { farm, requestId: req.requestId } };
                },
            }));
            res.status(out.statusCode).json(out.body);
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/:farmId", requireFarmAction("farm_read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farm = await prisma.farm.findUniqueOrThrow({
                where: { id: getUuidParam(req, "farmId") },
                include: {
                    subscription: { select: { plan: true, status: true, endAt: true } },
                },
            });
            res.status(200).json({
                farm,
                role: req.farmContext.role,
                assignedPondIds: req.farmContext.assignedPondIds,
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch("/:farmId", requireFarmAction("farm_write"), validateBody(UpdateFarmSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const body = req.body;
            const farmId = getUuidParam(req, "farmId");
            const updated = await prisma.$transaction(async (tx) => {
                const existing = await tx.farm.findUniqueOrThrow({ where: { id: farmId } });
                if (body.baseVersion !== undefined && existing.version !== body.baseVersion) {
                    throw new ConflictError("খামারের তথ্যে সংস্করণ বিরোধ রয়েছে।", {
                        serverVersion: existing.version,
                        serverRecord: existing,
                    });
                }
                const { baseVersion: _bv, ...fields } = body;
                const nextFarm = await tx.farm.update({
                    where: { id: farmId },
                    data: { ...fields, version: { increment: 1 } },
                });
                await tx.auditEvent.create({
                    data: {
                        farmId,
                        entityType: "FARM",
                        entityId: farmId,
                        actionBn: "খামারের তথ্য হালনাগাদ",
                        actorUserId: req.mobileUser.id,
                        actorNameBn: req.mobileUser.displayNameBn,
                        reasonBn: "Farm profile updated",
                        previousJson: existing,
                        nextJson: nextFarm,
                        requestId: req.requestId,
                    },
                });
                return nextFarm;
            });
            res.status(200).json({ farm: updated, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=farms.routes.js.map