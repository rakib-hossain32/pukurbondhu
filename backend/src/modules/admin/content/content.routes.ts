import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import { validateBody } from "../../../common/validation/validate.js";
import { adminContentController } from "./controllers/content.controller.js";
import {
  CreateAnnouncementSchema,
  CreateCampaignSchema,
  UpsertSpeciesSchema,
} from "./validations/content.validation.js";

export function createAdminContentRouter(): Router {
  const router = Router();
  router.use(requireAdminAuth);

  router.get(
    "/species",
    requireAdminPermission("platform.content.read"),
    adminContentController.listSpecies
  );
  router.post(
    "/species",
    requireAdminPermission("platform.content.manage"),
    requireRecentAdminStepUp(),
    validateBody(UpsertSpeciesSchema),
    adminContentController.upsertSpecies
  );

  router.get(
    "/announcements",
    requireAdminPermission("platform.content.read"),
    adminContentController.listAnnouncements
  );
  router.post(
    "/announcements",
    requireAdminPermission("platform.content.manage"),
    requireRecentAdminStepUp(),
    validateBody(CreateAnnouncementSchema),
    adminContentController.createAnnouncement
  );

  router.get(
    "/campaigns",
    requireAdminPermission("platform.content.read"),
    adminContentController.listCampaigns
  );
  router.post(
    "/campaigns",
    requireAdminPermission("platform.content.manage"),
    requireRecentAdminStepUp(),
    validateBody(CreateCampaignSchema),
    adminContentController.createCampaign
  );
  router.post(
    "/campaigns/:campaignId/dispatch",
    requireAdminPermission("platform.notifications.send"),
    requireRecentAdminStepUp(),
    adminContentController.dispatchCampaign
  );

  return router;
}
