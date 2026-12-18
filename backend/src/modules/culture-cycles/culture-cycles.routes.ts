import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { cultureCyclesController } from "./controllers/culture-cycles.controller.js";
import { CreateCycleSchema } from "./validations/culture-cycles.validation.js";

export function createCultureCyclesRouter(): Router {
  const router = Router();

  router.get(
    "/ponds/:pondId/cycles",
    requireMobileAuth,
    requireFarmAction("cycle_read"),
    cultureCyclesController.listByPond
  );

  router.post(
    "/ponds/:pondId/cycles",
    requireMobileAuth,
    requireFarmAction("cycle_write"),
    validateBody(CreateCycleSchema),
    cultureCyclesController.create
  );

  router.post(
    "/cycles/:cycleId/close",
    requireMobileAuth,
    requireFarmAction("cycle_write"),
    cultureCyclesController.close
  );

  return router;
}
