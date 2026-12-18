import { Router } from "express";
import { z } from "zod";
import { FarmRole } from "../../../generated/prisma/client.js";
import { toAreaDecimal } from "../../common/domain/calculations.js";
import { ConflictError } from "../../common/errors/app-error.js";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const CreatePondSchema = z.object({
    nameBn: z.string().min(1).max(100),
    nameEn: z.string().min(1).max(100),
    areaValue: z.number().positive(),
    areaUnit: z.enum(["DECIMAL", "ACRE", "HECTARE", "BIGHA"]).default("DECIMAL"),
    waterDepthFt: z.number().positive().optional(),
    pondTypeBn: z.string().max(80).default("মাটির পুকুর"),
    cultureSystemBn: z.string().max(80).default("আধা-নিবিড়"),
    locationBn: z.string().max(160).default(""),
});
const UpdatePondSchema = z.object({
    nameBn: z.string().min(1).max(100).optional(),
    nameEn: z.string().min(1).max(100).optional(),
    areaValue: z.number().positive().optional(),
    areaUnit: z.enum(["DECIMAL", "ACRE", "HECTARE", "BIGHA"]).optional(),
    waterDepthFt: z.number().positive().optional(),
    status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
    baseVersion: z.number().int().positive().optional(),
});
export function createPondsRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/farms/:farmId/ponds", requireFarmAction("pond_read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const ctx = req.farmContext;
            const search = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
            const statusFilter = req.query.status === "ACTIVE" || req.query.status === "ARCHIVED"
                ? req.query.status
                : undefined;
            const scopedIds = ctx.role === FarmRole.WORKER ? ctx.assignedPondIds ?? [] : undefined;
            const allScopedPonds = await prisma.pond.findMany({
                where: {
                    farmId,
                    ...(scopedIds !== undefined ? { id: { in: scopedIds } } : {}),
                },
                include: {
                    cycles: {
                        where: { status: "ACTIVE" },
                        take: 1,
                        orderBy: { startDate: "desc" },
                    },
                },
                orderBy: { createdAt: "asc" },
            });
            const counts = {
                all: allScopedPonds.length,
                active: allScopedPonds.filter((p) => p.status === "ACTIVE").length,
                archived: allScopedPonds.filter((p) => p.status === "ARCHIVED").length,
                activeCycle: allScopedPonds.filter((p) => p.cycles.length > 0).length,
            };
            const filtered = allScopedPonds.filter((p) => {
                if (statusFilter && p.status !== statusFilter) {
                    return false;
                }
                if (search) {
                    const hay = `${p.nameBn} ${p.nameEn} ${p.cycles[0]?.speciesBn ?? ""} ${p.cycles[0]?.speciesEn ?? ""}`.toLowerCase();
                    return hay.includes(search);
                }
                return true;
            });
            res.status(200).json({ ponds: filtered, counts, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/farms/:farmId/ponds", requireFarmAction("pond_write"), validateBody(CreatePondSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const body = req.body;
            const areaDecimal = toAreaDecimal(body.areaValue, body.areaUnit);
            const pond = await prisma.$transaction(async (tx) => {
                const created = await tx.pond.create({
                    data: {
                        farmId,
                        nameBn: body.nameBn,
                        nameEn: body.nameEn,
                        areaValue: body.areaValue,
                        areaUnit: body.areaUnit,
                        areaDecimal,
                        waterDepthFt: body.waterDepthFt,
                        pondTypeBn: body.pondTypeBn,
                        cultureSystemBn: body.cultureSystemBn,
                        locationBn: body.locationBn,
                    },
                });
                await tx.auditEvent.create({
                    data: {
                        farmId,
                        entityType: "POND",
                        entityId: created.id,
                        actionBn: "নতুন পুকুর যোগ",
                        actorUserId: req.mobileUser.id,
                        actorNameBn: req.mobileUser.displayNameBn,
                        reasonBn: "Pond registered",
                        nextJson: created,
                        requestId: req.requestId,
                    },
                });
                return created;
            });
            res.status(201).json({ pond, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch("/ponds/:pondId", requireFarmAction("pond_write"), validateBody(UpdatePondSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const pondId = getUuidParam(req, "pondId");
            const body = req.body;
            const updated = await prisma.$transaction(async (tx) => {
                const existing = await tx.pond.findUniqueOrThrow({ where: { id: pondId } });
                if (body.baseVersion !== undefined && existing.version !== body.baseVersion) {
                    throw new ConflictError("পুকুরের তথ্যে সংস্করণ বিরোধ রয়েছে।", {
                        serverVersion: existing.version,
                        serverRecord: existing,
                    });
                }
                const nextValue = body.areaValue ?? Number(existing.areaValue);
                const nextUnit = body.areaUnit ?? existing.areaUnit;
                const areaDecimal = toAreaDecimal(nextValue, nextUnit);
                const { baseVersion: _bv, ...fields } = body;
                return tx.pond.update({
                    where: { id: pondId },
                    data: {
                        ...fields,
                        areaDecimal,
                        version: { increment: 1 },
                    },
                });
            });
            res.status(200).json({ pond: updated, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=ponds.routes.js.map