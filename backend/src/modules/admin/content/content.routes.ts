import { Router } from "express";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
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
  router.use(requireAdminPermission("admin.content.manage"));

  router.get("/species", adminContentController.listSpecies);
  router.post(
    "/species",
    validateBody(UpsertSpeciesSchema),
    adminContentController.upsertSpecies
  );

  router.get("/announcements", adminContentController.listAnnouncements);
  router.post(
    "/announcements",
    validateBody(CreateAnnouncementSchema),
    adminContentController.createAnnouncement
  );

  router.get("/campaigns", adminContentController.listCampaigns);
  router.post(
    "/campaigns",
    validateBody(CreateCampaignSchema),
    adminContentController.createCampaign
  );
  router.post(
    "/campaigns/:campaignId/dispatch",
    adminContentController.dispatchCampaign
  );

  return router;
}
