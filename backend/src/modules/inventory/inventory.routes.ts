import { Router } from "express";
import { requireFarmAction } from "../farms/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../auth/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { inventoryController } from "./controllers/inventory.controller.js";
import {
  AdjustInventorySchema,
  CreateFeedProductSchema,
  FeedPurchaseSchema,
} from "./validations/inventory.validation.js";

export function createInventoryRouter(): Router {
  const router = Router();

  router.post(
    "/farms/:farmId/feed-products",
    requireMobileAuth,
    requireFarmAction("inventory_manage"),
    validateBody(CreateFeedProductSchema),
    inventoryController.createProduct
  );

  router.post(
    "/farms/:farmId/feed-purchases",
    requireMobileAuth,
    requireFarmAction("inventory_manage"),
    validateBody(FeedPurchaseSchema),
    inventoryController.recordPurchase
  );

  router.post(
    "/farms/:farmId/inventory/adjust",
    requireMobileAuth,
    requireFarmAction("inventory_manage"),
    validateBody(AdjustInventorySchema),
    inventoryController.adjust
  );

  return router;
}
