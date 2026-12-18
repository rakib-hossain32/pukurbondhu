import { Router } from "express";
import { z } from "zod";
import { WaterFlagStatus } from "../../../generated/prisma/client.js";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const WaterLogSchema = z.object({
    measuredAt: z.string().datetime(),
    ph: z.number().min(0).max(14).optional(),
    dissolvedOxygenMgL: z.number().min(0).max(25).optional(),
    tempCelsius: z.number().min(0).max(45).optional(),
    ammoniaMgL: z.number().min(0).max(10).optional(),
    alkalinityMgL: z.number().min(0).max(500).optional(),
    transparencyCm: z.number().min(0).max(200).optional(),
    methodBn: z.string().min(1).max(80).default("ডিজিটাল মিটার"),
    deviceBn: z.string().min(1).max(80).default("হ্যান্ডহেল্ড মিটার"),
    calibrated: z.boolean().default(true),
    notesBn: z.string().max(400).default(""),
});
export function createWaterQualityRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.post("/cycles/:cycleId/water-logs", requireFarmAction("water_log"), validateBody(WaterLogSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const cycleId = getUuidParam(req, "cycleId");
            const body = req.body;
            const cycle = await prisma.cultureCycle.findUniqueOrThrow({
                where: { id: cycleId },
                select: { id: true, farmId: true, pondId: true },
            });
            let flagStatus = WaterFlagStatus.NORMAL;
            if ((body.dissolvedOxygenMgL !== undefined && body.dissolvedOxygenMgL < 3.5) ||
                (body.ph !== undefined && (body.ph < 6.0 || body.ph > 9.0))) {
                flagStatus = WaterFlagStatus.CRITICAL;
            }
            else if ((body.dissolvedOxygenMgL !== undefined && body.dissolvedOxygenMgL < 4.5) ||
                (body.ammoniaMgL !== undefined && body.ammoniaMgL > 0.25)) {
                flagStatus = WaterFlagStatus.WARNING;
            }
            const log = await prisma.waterQualityLog.create({
                data: {
                    farmId: cycle.farmId,
                    pondId: cycle.pondId,
                    cycleId,
                    measuredAt: new Date(body.measuredAt),
                    ph: body.ph,
                    dissolvedOxygenMgL: body.dissolvedOxygenMgL,
                    tempCelsius: body.tempCelsius,
                    ammoniaMgL: body.ammoniaMgL,
                    alkalinityMgL: body.alkalinityMgL,
                    transparencyCm: body.transparencyCm,
                    methodBn: body.methodBn,
                    deviceBn: body.deviceBn,
                    calibrated: body.calibrated,
                    flagStatus,
                    notesBn: body.notesBn,
                    recordedByUserId: req.mobileUser.id,
                    recordedByBn: req.mobileUser.displayNameBn,
                },
            });
            res.status(201).json({ waterQualityLog: log, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=water-quality.routes.js.map