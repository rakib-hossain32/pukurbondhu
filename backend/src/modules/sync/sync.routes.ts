import { Router } from "express";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody, validateQuery } from "../../common/validation/validate.js";
import { syncController } from "./controllers/sync.controller.js";
import {
  SyncPullQuerySchema,
  SyncPushSchema,
} from "./validations/sync.validation.js";

export function createSyncRouter(): Router {
  const router = Router();

  router.post(
    "/push",
    requireMobileAuth,
    validateBody(SyncPushSchema),
    syncController.push
  );

  router.get(
    "/pull",
    requireMobileAuth,
    validateQuery(SyncPullQuerySchema),
    syncController.pull
  );

  return router;
}
