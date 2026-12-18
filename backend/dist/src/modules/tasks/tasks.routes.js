import { Router } from "express";
import { z } from "zod";
import { ForbiddenError } from "../../common/errors/app-error.js";
import { assertPondInScope, requireFarmAction, resolveFarmMembership, } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const CreateTaskSchema = z.object({
    pondId: z.string().uuid().optional(),
    titleBn: z.string().min(2).max(160),
    assigneeMemberId: z.string().uuid().optional(),
    dueDate: z.string().date(),
    notesBn: z.string().max(400).default(""),
});
export function createTasksRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/farms/:farmId/tasks", requireFarmAction("task_complete"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const ctx = req.farmContext;
            const tasks = await prisma.task.findMany({
                where: {
                    farmId,
                    ...(ctx.role === "WORKER" && ctx.assignedPondIds
                        ? {
                            OR: [
                                { pondId: { in: ctx.assignedPondIds } },
                                { assigneeMemberId: ctx.memberId ?? undefined },
                            ],
                        }
                        : {}),
                },
                orderBy: [{ completed: "asc" }, { dueDate: "asc" }],
            });
            res.status(200).json({ tasks, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/farms/:farmId/tasks", requireFarmAction("task_manage"), validateBody(CreateTaskSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const body = req.body;
            const task = await prisma.task.create({
                data: {
                    farmId,
                    pondId: body.pondId,
                    titleBn: body.titleBn,
                    assigneeMemberId: body.assigneeMemberId,
                    dueDate: new Date(body.dueDate),
                    notesBn: body.notesBn,
                },
            });
            res.status(201).json({ task, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/tasks/:taskId/complete", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const task = await prisma.task.findUniqueOrThrow({
                where: { id: getUuidParam(req, "taskId") },
            });
            const membership = await resolveFarmMembership(req.mobileUser.id, task.farmId);
            if (membership.role === "ACCOUNTANT") {
                throw new ForbiddenError("Accountant cannot complete operational tasks.");
            }
            if (membership.role === "WORKER" && task.pondId) {
                assertPondInScope(membership.assignedPondIds, task.pondId);
            }
            const updated = await prisma.task.update({
                where: { id: task.id },
                data: {
                    completed: true,
                    completedAt: new Date(),
                    completedByUserId: req.mobileUser.id,
                },
            });
            res.status(200).json({ task: updated, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=tasks.routes.js.map