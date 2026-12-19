import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { salesController } from "./controllers/sales.controller.js";
import { CreateSaleSchema } from "./validations/sales.validation.js";
export function createSalesRouter() {
    const router = Router();
    router.post("/harvests/:harvestId/sales", requireMobileAuth, requireFarmAction("finance_write"), validateBody(CreateSaleSchema), salesController.create);
    return router;
}
//# sourceMappingURL=sales.routes.js.map