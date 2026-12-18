import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { farmsController } from "./controllers/farms.controller.js";
import { CreateFarmSchema, UpdateFarmSchema } from "./validations/farms.validation.js";

export function createFarmsRouter(): Router {
  const router = Router();

  router.get("/", requireMobileAuth, farmsController.list);
  router.post(
    "/",
    requireMobileAuth,
    validateBody(CreateFarmSchema),
    farmsController.create
  );
  router.get(
    "/:farmId",
    requireMobileAuth,
    requireFarmAction("farm_read"),
    farmsController.getById
  );
  router.patch(
    "/:farmId",
    requireMobileAuth,
    requireFarmAction("farm_write"),
    validateBody(UpdateFarmSchema),
    farmsController.update
  );

  return router;
}
