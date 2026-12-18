import { Router } from "express";
import { z } from "zod";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const GrowthSampleSchema = z.object({
    sampleDate: z.string().date(),
    sampleCount: z.number().int().positive(),
    totalSampleWeightKg: z.number().positive(),
    measurementMethodBn: z.string().max(100).default("জাল টেনে নমুনা ওজন"),
    notesBn: z.string().max(400).default(""),
});
export function createGrowthRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.post("/cycles/:cycleId/growth-samples", requireFarmAction("growth_log"), validateBody(GrowthSampleSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const cycleId = getUuidParam(req, "cycleId");
            const body = req.body;
            const cycle = await prisma.cultureCycle.findUniqueOrThrow({
                where: { id: cycleId },
                select: { id: true, farmId: true, pondId: true },
            });
            const avgWeightG = Number(((body.totalSampleWeightKg * 1000) / body.sampleCount).toFixed(3));
            const prev = await prisma.growthSample.findFirst({
                where: { cycleId },
                orderBy: { sampleDate: "desc" },
                select: { avgWeightG: true },
            });
            const sample = await prisma.growthSample.create({
                data: {
                    farmId: cycle.farmId,
                    pondId: cycle.pondId,
                    cycleId,
                    sampleDate: new Date(body.sampleDate),
                    sampleCount: body.sampleCount,
                    totalSampleWeightKg: body.totalSampleWeightKg,
                    avgWeightG,
                    prevAvgWeightG: prev ? Number(prev.avgWeightG) : null,
                    measurementMethodBn: body.measurementMethodBn,
                    notesBn: body.notesBn,
                    recordedByUserId: req.mobileUser.id,
                    recordedByBn: req.mobileUser.displayNameBn,
                },
            });
            res.status(201).json({ growthSample: sample, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=growth.routes.js.map