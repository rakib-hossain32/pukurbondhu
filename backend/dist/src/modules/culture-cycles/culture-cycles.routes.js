import { Router } from "express";
import { z } from "zod";
import { ConflictError } from "../../common/errors/app-error.js";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const CreateCycleSchema = z.object({
    nameBn: z.string().min(2).max(120),
    cultureMethodBn: z.string().min(2).max(100),
    speciesIds: z.array(z.string()).default([]),
    speciesBn: z.string().min(1).max(120),
    speciesEn: z.string().min(1).max(120),
    responsibleMemberId: z.string().uuid().optional(),
    startDate: z.string().date(),
    expectedEndDate: z.string().date().optional(),
    notesBn: z.string().max(400).default(""),
});
export function createCultureCyclesRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/ponds/:pondId/cycles", requireFarmAction("cycle_read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const cycles = await prisma.cultureCycle.findMany({
                where: { pondId: getUuidParam(req, "pondId") },
                orderBy: { startDate: "desc" },
            });
            res.status(200).json({ cycles, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/ponds/:pondId/cycles", requireFarmAction("cycle_write"), validateBody(CreateCycleSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const pondId = getUuidParam(req, "pondId");
            const farmId = req.farmContext.farmId;
            const body = req.body;
            const cycle = await prisma.$transaction(async (tx) => {
                const activeExists = await tx.cultureCycle.findFirst({
                    where: { pondId, status: "ACTIVE" },
                });
                if (activeExists) {
                    throw new ConflictError("এই পুকুরে ইতিমধ্যে একটি সক্রিয় চাষ চক্র চলমান রয়েছে।");
                }
                return tx.cultureCycle.create({
                    data: {
                        farmId,
                        pondId,
                        nameBn: body.nameBn,
                        cultureMethodBn: body.cultureMethodBn,
                        speciesIds: body.speciesIds,
                        speciesBn: body.speciesBn,
                        speciesEn: body.speciesEn,
                        responsibleMemberId: body.responsibleMemberId,
                        startDate: new Date(body.startDate),
                        expectedEndDate: body.expectedEndDate
                            ? new Date(body.expectedEndDate)
                            : undefined,
                        notesBn: body.notesBn,
                    },
                });
            });
            res.status(201).json({ cycle, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/cycles/:cycleId/close", requireFarmAction("cycle_write"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const cycleId = getUuidParam(req, "cycleId");
            const cycle = await prisma.cultureCycle.update({
                where: { id: cycleId },
                data: {
                    status: "CLOSED",
                    actualEndDate: new Date(),
                    version: { increment: 1 },
                },
            });
            res.status(200).json({ cycle, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=culture-cycles.routes.js.map