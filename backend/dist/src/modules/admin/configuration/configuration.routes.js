import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import { validateBody } from "../../../common/validation/validate.js";
import { adminConfigurationController } from "./controllers/configuration.controller.js";
import { UpsertConfigSchema, UpsertFeatureFlagSchema, } from "./validations/configuration.validation.js";
export function createAdminConfigurationRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.use(requireAdminPermission("admin.config.manage"));
    router.get("/flags", adminConfigurationController.listFlags);
    router.put("/flags", requireRecentAdminStepUp(), validateBody(UpsertFeatureFlagSchema), adminConfigurationController.upsertFlag);
    router.get("/settings", adminConfigurationController.listSettings);
    router.put("/settings", requireRecentAdminStepUp(), validateBody(UpsertConfigSchema), adminConfigurationController.upsertSetting);
    return router;
}
//# sourceMappingURL=configuration.routes.js.map