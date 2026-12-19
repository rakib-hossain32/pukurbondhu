import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { paymentsController } from "./controllers/payments.controller.js";
import { RecordPaymentSchema } from "./validations/payments.validation.js";
export function createPaymentsRouter() {
    const router = Router();
    router.post("/sales/:saleId/payments", requireMobileAuth, requireFarmAction("finance_write"), validateBody(RecordPaymentSchema), paymentsController.create);
    return router;
}
//# sourceMappingURL=payments.routes.js.map