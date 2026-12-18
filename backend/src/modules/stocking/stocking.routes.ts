import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { stockingController } from "./controllers/stocking.controller.js";
import {
  CreateStockingSchema,
  TransferSchema,
} from "./validations/stocking.validation.js";

export function createStockingRouter(): Router {
  const router = Router();

  router.post(
    "/cycles/:cycleId/stocking-events",
    requireMobileAuth,
    requireFarmAction("stocking_write"),
    validateBody(CreateStockingSchema),
    stockingController.createStocking
  );

  router.post(
    "/farms/:farmId/transfers",
    requireMobileAuth,
    requireFarmAction("stocking_write"),
    validateBody(TransferSchema),
    stockingController.transferFish
  );

  return router;
}
