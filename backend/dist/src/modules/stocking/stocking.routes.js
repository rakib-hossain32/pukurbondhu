import { Router } from "express";
import { z } from "zod";
import { calcInitialBiomassKg, normalizeWeightToGrams, } from "../../common/domain/calculations.js";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const CreateStockingSchema = z.object({
    speciesId: z.string().uuid().optional(),
    speciesBn: z.string().min(1).max(100),
    hatcheryBn: z.string().min(1).max(120),
    stockingDate: z.string().date(),
    fingerlingCount: z.number().int().positive(),
    avgInitialWeight: z.number().positive(),
    weightUnit: z.enum(["G", "KG"]).default("G"),
    unitPrice: z.number().nonnegative(),
    notesBn: z.string().max(400).default(""),
});
const TransferSchema = z.object({
    fromPondId: z.string().uuid(),
    toPondId: z.string().uuid(),
    fromCycleId: z.string().uuid(),
    toCycleId: z.string().uuid(),
    speciesBn: z.string().min(1).max(100),
    transferDate: z.string().date(),
    fishCount: z.number().int().positive(),
    estimatedWeightKg: z.number().positive(),
    notesBn: z.string().max(400).default(""),
});
export function createStockingRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.post("/cycles/:cycleId/stocking-events", requireFarmAction("stocking_write"), validateBody(CreateStockingSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const cycleId = getUuidParam(req, "cycleId");
            const body = req.body;
            const cycle = await prisma.cultureCycle.findUniqueOrThrow({
                where: { id: cycleId },
                select: { id: true, farmId: true, pondId: true },
            });
            const avgWeightG = normalizeWeightToGrams(body.avgInitialWeight, body.weightUnit);
            const initialBiomassKg = calcInitialBiomassKg(body.fingerlingCount, avgWeightG);
            const totalCost = Number((body.fingerlingCount * body.unitPrice).toFixed(2));
            const stocking = await prisma.stockingEvent.create({
                data: {
                    farmId: cycle.farmId,
                    pondId: cycle.pondId,
                    cycleId,
                    speciesId: body.speciesId,
                    speciesBn: body.speciesBn,
                    hatcheryBn: body.hatcheryBn,
                    stockingDate: new Date(body.stockingDate),
                    fingerlingCount: body.fingerlingCount,
                    avgInitialWeight: body.avgInitialWeight,
                    weightUnit: body.weightUnit,
                    avgInitialWeightG: avgWeightG,
                    initialBiomassKg,
                    unitPrice: body.unitPrice,
                    totalCost,
                    notesBn: body.notesBn,
                    createdByUserId: req.mobileUser.id,
                },
            });
            res.status(201).json({ stocking, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/farms/:farmId/transfers", requireFarmAction("stocking_write"), validateBody(TransferSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const body = req.body;
            const transfer = await prisma.$transaction(async (tx) => {
                const created = await tx.fishTransfer.create({
                    data: {
                        farmId,
                        fromPondId: body.fromPondId,
                        toPondId: body.toPondId,
                        fromCycleId: body.fromCycleId,
                        toCycleId: body.toCycleId,
                        speciesBn: body.speciesBn,
                        transferDate: new Date(body.transferDate),
                        fishCount: body.fishCount,
                        estimatedWeightKg: body.estimatedWeightKg,
                        actorUserId: req.mobileUser.id,
                        actorNameBn: req.mobileUser.displayNameBn,
                        notesBn: body.notesBn,
                    },
                });
                await tx.auditEvent.create({
                    data: {
                        farmId,
                        entityType: "FISH_TRANSFER",
                        entityId: created.id,
                        actionBn: "মাছ স্থানান্তর",
                        actorUserId: req.mobileUser.id,
                        actorNameBn: req.mobileUser.displayNameBn,
                        reasonBn: "Stock transfer",
                        nextJson: created,
                        requestId: req.requestId,
                    },
                });
                return created;
            });
            res.status(201).json({ transfer, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=stocking.routes.js.map