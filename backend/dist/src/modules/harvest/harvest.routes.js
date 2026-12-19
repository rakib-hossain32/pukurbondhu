import { Router } from "express";
import { requireFarmAction } from "../farms/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../auth/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { harvestController } from "./controllers/harvest.controller.js";
import { CreateHarvestSchema } from "./validations/harvest.validation.js";
export function createHarvestRouter() {
    const router = Router();
    router.post("/cycles/:cycleId/harvests", requireMobileAuth, requireFarmAction("harvest_write"), validateBody(CreateHarvestSchema), harvestController.create);
    return router;
}
//# sourceMappingURL=harvest.routes.js.map