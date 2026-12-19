import { Router } from "express";
import { requireFarmAction } from "../farms/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../auth/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { waterQualityController } from "./controllers/water-quality.controller.js";
import { WaterLogSchema } from "./validations/water-quality.validation.js";
export function createWaterQualityRouter() {
    const router = Router();
    router.post("/cycles/:cycleId/water-logs", requireMobileAuth, requireFarmAction("water_log"), validateBody(WaterLogSchema), waterQualityController.create);
    return router;
}
//# sourceMappingURL=water-quality.routes.js.map