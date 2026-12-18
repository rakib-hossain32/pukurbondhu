import { Router } from "express";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
export function createNotificationsRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const userId = req.mobileUser.id;
            const notifications = await prisma.notification.findMany({
                where: {
                    OR: [{ userId }, { userId: null, targetRole: "all" }],
                },
                orderBy: { createdAt: "desc" },
                take: 50,
            });
            res.status(200).json({ notifications, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/:notificationId/read", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const updated = await prisma.notification.update({
                where: { id: getUuidParam(req, "notificationId") },
                data: { readAt: new Date() },
            });
            res.status(200).json({ notification: updated, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=notifications.routes.js.map