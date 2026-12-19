import { Router } from "express";
import { requireFarmAction } from "../farms/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../auth/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { growthController } from "./controllers/growth.controller.js";
import { GrowthSampleSchema } from "./validations/growth.validation.js";

export function createGrowthRouter(): Router {
  const router = Router();

  router.post(
    "/cycles/:cycleId/growth-samples",
    requireMobileAuth,
    requireFarmAction("growth_log"),
    validateBody(GrowthSampleSchema),
    growthController.createSample
  );

  return router;
}
