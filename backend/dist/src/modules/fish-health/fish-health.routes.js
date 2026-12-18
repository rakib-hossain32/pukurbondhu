import { Router } from "express";
import { z } from "zod";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const MortalityLogSchema = z.object({
    recordedDate: z.string().date(),
    recordedTime: z.string().max(20).default("08:00"),
    speciesBn: z.string().min(1).max(100),
    mortalityCount: z.number().int().positive(),
    estimatedWeightKg: z.number().nonnegative().optional(),
    symptomsBn: z.string().min(1).max(300),
    fishBehaviourBn: z.string().max(300).default(""),
    actionTakenBn: z.string().max(300).default(""),
    consultedOfficer: z.boolean().default(false),
    nonDiagnosticDisclaimerAccepted: z.literal(true, {
        message: "Non-diagnostic attestation is required.",
    }),
});
export function createFishHealthRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.post("/cycles/:cycleId/mortality-logs", requireFarmAction("mortality_log"), validateBody(MortalityLogSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const cycleId = getUuidParam(req, "cycleId");
            const body = req.body;
            const cycle = await prisma.cultureCycle.findUniqueOrThrow({
                where: { id: cycleId },
                select: { id: true, farmId: true, pondId: true },
            });
            const log = await prisma.mortalityLog.create({
                data: {
                    farmId: cycle.farmId,
                    pondId: cycle.pondId,
                    cycleId,
                    recordedDate: new Date(body.recordedDate),
                    recordedTime: body.recordedTime,
                    speciesBn: body.speciesBn,
                    mortalityCount: body.mortalityCount,
                    estimatedWeightKg: body.estimatedWeightKg,
                    symptomsBn: body.symptomsBn,
                    fishBehaviourBn: body.fishBehaviourBn,
                    actionTakenBn: body.actionTakenBn,
                    consultedOfficer: body.consultedOfficer,
                    nonDiagnosticDisclaimerAccepted: body.nonDiagnosticDisclaimerAccepted,
                    recordedByUserId: req.mobileUser.id,
                    recordedByBn: req.mobileUser.displayNameBn,
                },
            });
            res.status(201).json({ mortalityLog: log, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=fish-health.routes.js.map