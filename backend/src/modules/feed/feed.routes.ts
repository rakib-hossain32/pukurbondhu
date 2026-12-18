import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { feedController } from "./controllers/feed.controller.js";
import { FeedLogCreateSchema } from "./validations/feed.validation.js";

export function createFeedRouter(): Router {
  const router = Router();

  router.get(
    "/farms/:farmId/feed-products",
    requireMobileAuth,
    requireFarmAction("feed_read"),
    feedController.listProducts
  );

  router.post(
    "/cycles/:cycleId/feed-logs",
    requireMobileAuth,
    requireFarmAction("feed_log"),
    validateBody(FeedLogCreateSchema),
    feedController.createFeedLog
  );

  return router;
}
