import { Router } from "express";
import { z } from "zod";
import { NotFoundError } from "../../../common/errors/app-error.js";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { validateBody } from "../../../common/validation/validate.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { getPrisma } from "../../../database/prisma-client.js";
import { writeAdminAuditLog } from "../audit-logs/audit-writer.js";
const UpdateSubscriptionSchema = z.object({
    plan: z.enum(["FREE", "TRIAL", "STANDARD", "PRO", "TEAM"]).optional(),
    status: z
        .enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED", "EXPIRED"])
        .optional(),
    endAt: z.string().datetime().nullable().optional(),
    monthlyPriceBdt: z.number().nonnegative().optional(),
    reason: z.string().min(5).max(300),
});
export function createAdminSubscriptionsRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.get("/", requireAdminPermission("admin.subscriptions.read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const subscriptions = await prisma.subscription.findMany({
                include: {
                    farm: { select: { id: true, nameBn: true, nameEn: true, districtBn: true } },
                },
                orderBy: { updatedAt: "desc" },
                take: 50,
            });
            res.status(200).json({ subscriptions, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch("/:farmId", requireAdminPermission("admin.subscriptions.manage"), validateBody(UpdateSubscriptionSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const body = req.body;
            const existing = await prisma.subscription.findUnique({ where: { farmId } });
            if (!existing) {
                throw new NotFoundError("Farm subscription not found.");
            }
            const updated = await prisma.subscription.update({
                where: { farmId },
                data: {
                    ...(body.plan ? { plan: body.plan } : {}),
                    ...(body.status ? { status: body.status } : {}),
                    ...(body.endAt !== undefined
                        ? { endAt: body.endAt ? new Date(body.endAt) : null }
                        : {}),
                    ...(body.monthlyPriceBdt !== undefined
                        ? { monthlyPriceBdt: body.monthlyPriceBdt }
                        : {}),
                    updatedByAdminId: req.adminUser.id,
                },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "SUBSCRIPTION_UPDATED",
                targetType: "subscription",
                targetId: existing.id,
                reason: body.reason,
                requestId: req.requestId,
                ip: req.ip,
                before: { plan: existing.plan, status: existing.status },
                after: { plan: updated.plan, status: updated.status },
            });
            res.status(200).json({ subscription: updated, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=subscriptions.routes.js.map