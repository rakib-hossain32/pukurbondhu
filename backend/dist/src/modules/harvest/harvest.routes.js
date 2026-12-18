import { Router } from "express";
import { z } from "zod";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const CreateHarvestSchema = z.object({
    harvestType: z.enum(["PARTIAL", "FINAL"]),
    harvestDate: z.string().date(),
    speciesBn: z.string().min(1).max(100),
    fishCount: z.number().int().positive(),
    totalWeightKg: z.number().positive(),
    pricePerKg: z.number().nonnegative(),
    notesBn: z.string().max(400).default(""),
    closeCycle: z.boolean().default(false),
});
export function createHarvestRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.post("/cycles/:cycleId/harvests", requireFarmAction("harvest_write"), validateBody(CreateHarvestSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const cycleId = getUuidParam(req, "cycleId");
            const body = req.body;
            const harvest = await prisma.$transaction(async (tx) => {
                const cycle = await tx.cultureCycle.findUniqueOrThrow({
                    where: { id: cycleId },
                });
                const avgWeightG = Number(((body.totalWeightKg * 1000) / body.fishCount).toFixed(3));
                const grossTotal = Number((body.totalWeightKg * body.pricePerKg).toFixed(2));
                const created = await tx.harvest.create({
                    data: {
                        farmId: cycle.farmId,
                        pondId: cycle.pondId,
                        cycleId,
                        harvestType: body.harvestType,
                        harvestDate: new Date(body.harvestDate),
                        speciesBn: body.speciesBn,
                        fishCount: body.fishCount,
                        totalWeightKg: body.totalWeightKg,
                        avgWeightG,
                        pricePerKg: body.pricePerKg,
                        grossTotal,
                        notesBn: body.notesBn,
                        closedCycle: body.closeCycle,
                        recordedByUserId: req.mobileUser.id,
                        recordedByBn: req.mobileUser.displayNameBn,
                    },
                });
                if (body.closeCycle || body.harvestType === "FINAL") {
                    await tx.cultureCycle.update({
                        where: { id: cycleId },
                        data: {
                            status: "CLOSED",
                            actualEndDate: new Date(body.harvestDate),
                            version: { increment: 1 },
                        },
                    });
                }
                await tx.auditEvent.create({
                    data: {
                        farmId: cycle.farmId,
                        entityType: "HARVEST",
                        entityId: created.id,
                        actionBn: body.harvestType === "FINAL" ? "চূড়ান্ত আহরণ" : "আংশিক আহরণ",
                        actorUserId: req.mobileUser.id,
                        actorNameBn: req.mobileUser.displayNameBn,
                        reasonBn: "Harvest recorded",
                        nextJson: {
                            harvestType: body.harvestType,
                            totalWeightKg: body.totalWeightKg,
                        },
                        requestId: req.requestId,
                    },
                });
                return created;
            });
            res.status(201).json({ harvest, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=harvest.routes.js.map