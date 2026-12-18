import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody, validateQuery } from "../../common/validation/validate.js";
import { pondsController } from "./controllers/ponds.controller.js";
import {
  CreatePondSchema,
  ListPondsQuerySchema,
  UpdatePondSchema,
} from "./validations/ponds.validation.js";

export function createPondsRouter(): Router {
  const router = Router();

  router.get(
    "/farms/:farmId/ponds",
    requireMobileAuth,
    requireFarmAction("pond_read"),
    validateQuery(ListPondsQuerySchema),
    pondsController.list
  );

  router.post(
    "/farms/:farmId/ponds",
    requireMobileAuth,
    requireFarmAction("pond_write"),
    validateBody(CreatePondSchema),
    pondsController.create
  );

  router.patch(
    "/ponds/:pondId",
    requireMobileAuth,
    requireFarmAction("pond_write"),
    validateBody(UpdatePondSchema),
    pondsController.update
  );

  return router;
}
