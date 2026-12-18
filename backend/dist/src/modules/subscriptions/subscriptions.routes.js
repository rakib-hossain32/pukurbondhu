import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
export function createSubscriptionsRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/farms/:farmId/subscription", requireFarmAction("farm_read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const subscription = await prisma.subscription.findUnique({
                where: { farmId: getUuidParam(req, "farmId") },
                select: {
                    id: true,
                    plan: true,
                    status: true,
                    startAt: true,
                    endAt: true,
                    storeProvider: true,
                    autoRenew: true,
                    monthlyPriceBdt: true,
                },
            });
            res.status(200).json({ subscription, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=subscriptions.routes.js.map