import { Router } from "express";
import { z } from "zod";
import { NotFoundError } from "../../../common/errors/app-error.js";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { maskPhoneNumber } from "../../../common/middleware/redact-sensitive.js";
import { validateBody } from "../../../common/validation/validate.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { getPrisma } from "../../../database/prisma-client.js";
import { writeAdminAuditLog } from "../audit-logs/audit-writer.js";
const UpdateUserStatusSchema = z.object({
    status: z.enum(["ACTIVE", "SUSPENDED"]),
    reason: z.string().min(5, "Audit reason must be at least 5 characters").max(300),
});
const DeletionDecisionSchema = z.object({
    decision: z.enum(["APPROVED", "REJECTED", "EXECUTED"]),
    reviewNote: z.string().min(5).max(400),
});
export function createAdminUsersRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.get("/", requireAdminPermission("admin.users.read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
            const status = typeof req.query.status === "string" &&
                ["ACTIVE", "SUSPENDED", "DELETION_PENDING", "DELETED"].includes(req.query.status)
                ? req.query.status
                : undefined;
            const page = Math.max(1, Number(req.query.page ?? 1) || 1);
            const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20) || 20));
            const where = {
                ...(status ? { status } : {}),
                ...(q
                    ? {
                        OR: [
                            { displayNameBn: { contains: q, mode: "insensitive" } },
                            { displayNameEn: { contains: q, mode: "insensitive" } },
                        ],
                    }
                    : {}),
            };
            const [total, rawUsers] = await Promise.all([
                prisma.user.count({ where }),
                prisma.user.findMany({
                    where,
                    select: {
                        id: true,
                        phone: true,
                        displayNameBn: true,
                        displayNameEn: true,
                        locale: true,
                        activeRole: true,
                        status: true,
                        lastActiveAt: true,
                        createdAt: true,
                        _count: { select: { ownedFarms: true, memberships: true } },
                    },
                    orderBy: { createdAt: "desc" },
                    skip: (page - 1) * pageSize,
                    take: pageSize,
                }),
            ]);
            const users = rawUsers.map((u) => ({
                id: u.id,
                maskedPhone: maskPhoneNumber(u.phone),
                displayNameBn: u.displayNameBn,
                displayNameEn: u.displayNameEn,
                locale: u.locale,
                activeRole: u.activeRole,
                status: u.status,
                lastActiveAt: u.lastActiveAt,
                createdAt: u.createdAt,
                ownedFarmCount: u._count.ownedFarms,
                membershipCount: u._count.memberships,
            }));
            res.status(200).json({ users, total, page, pageSize, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/deletion-requests", requireAdminPermission("admin.users.read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const requests = await prisma.accountDeletionRequest.findMany({
                include: {
                    user: {
                        select: {
                            id: true,
                            phone: true,
                            displayNameBn: true,
                            displayNameEn: true,
                            status: true,
                        },
                    },
                },
                orderBy: { requestedAt: "desc" },
                take: 50,
            });
            res.status(200).json({
                deletionRequests: requests.map((r) => ({
                    ...r,
                    user: {
                        ...r.user,
                        phone: undefined,
                        maskedPhone: maskPhoneNumber(r.user.phone),
                    },
                })),
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/deletion-requests/:requestId/decision", requireAdminPermission("admin.users.manage"), validateBody(DeletionDecisionSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const reqId = getUuidParam(req, "requestId");
            const { decision, reviewNote } = req.body;
            const existing = await prisma.accountDeletionRequest.findUnique({
                where: { id: reqId },
            });
            if (!existing) {
                throw new NotFoundError("Account deletion request not found.");
            }
            const updated = await prisma.$transaction(async (tx) => {
                const nextReq = await tx.accountDeletionRequest.update({
                    where: { id: reqId },
                    data: {
                        status: decision,
                        reviewedByAdminId: req.adminUser.id,
                        reviewedAt: new Date(),
                        reviewNote,
                        ...(decision === "EXECUTED" ? { executedAt: new Date() } : {}),
                    },
                });
                if (decision === "EXECUTED") {
                    await tx.user.update({
                        where: { id: existing.userId },
                        data: {
                            status: "DELETED",
                            phone: `deleted:${existing.userId}`,
                            displayNameBn: "মুছে ফেলা ব্যবহারকারী",
                            displayNameEn: "Deleted User",
                        },
                    });
                    await tx.userSession.updateMany({
                        where: { userId: existing.userId, revokedAt: null },
                        data: { revokedAt: new Date() },
                    });
                }
                else if (decision === "REJECTED") {
                    await tx.user.update({
                        where: { id: existing.userId },
                        data: { status: "ACTIVE" },
                    });
                }
                return nextReq;
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "USER_DELETION_REQUEST_DECISION",
                targetType: "account_deletion_request",
                targetId: reqId,
                reason: reviewNote,
                requestId: req.requestId,
                ip: req.ip,
                before: { status: existing.status },
                after: { status: updated.status },
            });
            res.status(200).json({ deletionRequest: updated, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch("/:userId/status", requireAdminPermission("admin.users.manage"), validateBody(UpdateUserStatusSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const userId = getUuidParam(req, "userId");
            const { status, reason } = req.body;
            const existing = await prisma.user.findUnique({ where: { id: userId } });
            if (!existing) {
                throw new NotFoundError("User account not found.");
            }
            const updated = await prisma.$transaction(async (tx) => {
                const nextUser = await tx.user.update({
                    where: { id: userId },
                    data: {
                        status: status,
                        suspendedReason: status === "SUSPENDED" ? reason : null,
                        suspendedAt: status === "SUSPENDED" ? new Date() : null,
                    },
                });
                if (status === "SUSPENDED") {
                    await tx.userSession.updateMany({
                        where: { userId, revokedAt: null },
                        data: { revokedAt: new Date() },
                    });
                }
                return nextUser;
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: status === "SUSPENDED" ? "USER_SUSPENDED" : "USER_REACTIVATED",
                targetType: "user",
                targetId: userId,
                reason,
                requestId: req.requestId,
                ip: req.ip,
                before: { status: existing.status },
                after: { status: updated.status },
            });
            res.status(200).json({
                user: {
                    id: updated.id,
                    maskedPhone: maskPhoneNumber(updated.phone),
                    displayNameBn: updated.displayNameBn,
                    status: updated.status,
                },
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=users.routes.js.map