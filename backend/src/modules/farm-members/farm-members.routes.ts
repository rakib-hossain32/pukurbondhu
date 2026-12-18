import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { farmMembersController } from "./controllers/farm-members.controller.js";
import {
  InviteMemberSchema,
  UpdatePondScopeSchema,
} from "./validations/farm-members.validation.js";

export function createFarmMembersRouter(): Router {
  const router = Router();

  router.get(
    "/farms/:farmId/members",
    requireMobileAuth,
    requireFarmAction("team_manage"),
    farmMembersController.list
  );

  router.post(
    "/farms/:farmId/members",
    requireMobileAuth,
    requireFarmAction("team_manage"),
    validateBody(InviteMemberSchema),
    farmMembersController.invite
  );

  router.patch(
    "/farms/:farmId/members/:memberId/ponds",
    requireMobileAuth,
    requireFarmAction("team_manage"),
    validateBody(UpdatePondScopeSchema),
    farmMembersController.updatePonds
  );

  return router;
}
