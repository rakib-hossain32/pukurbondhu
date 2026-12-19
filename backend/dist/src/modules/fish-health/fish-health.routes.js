import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { fishHealthController } from "./controllers/fish-health.controller.js";
import { MortalityLogSchema } from "./validations/fish-health.validation.js";
export function createFishHealthRouter() {
    const router = Router();
    router.post("/cycles/:cycleId/mortality-logs", requireMobileAuth, requireFarmAction("mortality_log"), validateBody(MortalityLogSchema), fishHealthController.createMortalityLog);
    return router;
}
//# sourceMappingURL=fish-health.routes.js.map