import { Router } from "express";
import { z } from "zod";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const InviteMemberSchema = z.object({
    nameBn: z.string().min(2).max(100),
    phone: z.string().regex(/^\+8801[3-9]\d{8}$/),
    role: z.enum(["MANAGER", "WORKER", "ACCOUNTANT"]),
    assignedPondIds: z.array(z.string().uuid()).default([]),
});
const UpdatePondScopeSchema = z.object({
    pondIds: z.array(z.string().uuid()),
});
export function createFarmMembersRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/farms/:farmId/members", requireFarmAction("team_manage"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const members = await prisma.farmMember.findMany({
                where: { farmId: getUuidParam(req, "farmId"), status: "ACTIVE" },
                include: { pondScopes: { select: { pondId: true } } },
                orderBy: { createdAt: "asc" },
            });
            res.status(200).json({ members, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/farms/:farmId/members", requireFarmAction("team_manage"), validateBody(InviteMemberSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const body = req.body;
            const member = await prisma.$transaction(async (tx) => {
                const matchedUser = await tx.user.findUnique({
                    where: { phone: body.phone },
                    select: { id: true },
                });
                const created = await tx.farmMember.create({
                    data: {
                        farmId,
                        userId: matchedUser?.id ?? null,
                        nameBn: body.nameBn,
                        phone: body.phone,
                        role: body.role,
                        inviteStatus: matchedUser ? "ACCEPTED" : "PENDING",
                        invitedByUserId: req.mobileUser.id,
                    },
                });
                if (body.role === "WORKER" && body.assignedPondIds.length > 0) {
                    const validPonds = await tx.pond.findMany({
                        where: { farmId, id: { in: body.assignedPondIds } },
                        select: { id: true },
                    });
                    await tx.memberPondScope.createMany({
                        data: validPonds.map((p) => ({
                            memberId: created.id,
                            pondId: p.id,
                        })),
                        skipDuplicates: true,
                    });
                }
                await tx.auditEvent.create({
                    data: {
                        farmId,
                        entityType: "FARM_MEMBER",
                        entityId: created.id,
                        actionBn: "নতুন সদস্য আমন্ত্রণ",
                        actorUserId: req.mobileUser.id,
                        actorNameBn: req.mobileUser.displayNameBn,
                        reasonBn: `Invited ${body.role}`,
                        nextJson: { role: body.role, assignedPondIds: body.assignedPondIds },
                        requestId: req.requestId,
                    },
                });
                return tx.farmMember.findUniqueOrThrow({
                    where: { id: created.id },
                    include: { pondScopes: { select: { pondId: true } } },
                });
            });
            res.status(201).json({ member, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch("/farms/:farmId/members/:memberId/ponds", requireFarmAction("team_manage"), validateBody(UpdatePondScopeSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const memberId = getUuidParam(req, "memberId");
            const { pondIds } = req.body;
            const scopes = await prisma.$transaction(async (tx) => {
                const validPonds = await tx.pond.findMany({
                    where: { farmId, id: { in: pondIds } },
                    select: { id: true },
                });
                await tx.memberPondScope.deleteMany({ where: { memberId } });
                await tx.memberPondScope.createMany({
                    data: validPonds.map((p) => ({ memberId, pondId: p.id })),
                    skipDuplicates: true,
                });
                return tx.memberPondScope.findMany({ where: { memberId } });
            });
            res.status(200).json({ scopes, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=farm-members.routes.js.map