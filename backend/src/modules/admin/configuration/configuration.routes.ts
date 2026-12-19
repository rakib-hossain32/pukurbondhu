import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import { validateBody } from "../../../common/validation/validate.js";
import { adminConfigurationController } from "./controllers/configuration.controller.js";
import {
  UpsertConfigSchema,
  UpsertFeatureFlagSchema,
} from "./validations/configuration.validation.js";

export function createAdminConfigurationRouter(): Router {
  const router = Router();
  router.use(requireAdminAuth);

  router.get(
    "/flags",
    requireAdminPermission("platform.config.read"),
    adminConfigurationController.listFlags
  );
  router.put(
    "/flags",
    requireAdminPermission("platform.config.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpsertFeatureFlagSchema),
    adminConfigurationController.upsertFlag
  );
  router.get(
    "/settings",
    requireAdminPermission("platform.config.read"),
    adminConfigurationController.listSettings
  );
  router.put(
    "/settings",
    requireAdminPermission("platform.config.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpsertConfigSchema),
    adminConfigurationController.upsertSetting
  );

  return router;
}
