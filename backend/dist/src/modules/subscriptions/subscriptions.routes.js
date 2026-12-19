import { Router } from "express";
import { requireFarmAction } from "../farms/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../auth/guards/mobile-auth.guard.js";
import { subscriptionsController } from "./controllers/subscriptions.controller.js";
export function createSubscriptionsRouter() {
    const router = Router();
    router.get("/farms/:farmId/subscription", requireMobileAuth, requireFarmAction("farm_read"), subscriptionsController.getByFarm);
    return router;
}
//# sourceMappingURL=subscriptions.routes.js.map