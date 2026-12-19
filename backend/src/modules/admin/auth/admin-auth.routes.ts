import { Router } from "express";
import { requireAdminAuth } from "./guards/admin-auth.guard.js";
import { requireRecentAdminStepUp } from "./guards/admin-step-up.guard.js";
import { adminAuthRateLimiter } from "../../../common/middleware/rate-limiter.js";
import { validateBody } from "../../../common/validation/validate.js";
import { adminAuthController } from "./controllers/admin-auth.controller.js";
import {
  AdminLoginSchema,
  ChangePasswordSchema,
  MfaVerifySchema,
  StepUpVerifySchema,
} from "./validations/admin-auth.validation.js";

export function createAdminAuthRouter(): Router {
  const router = Router();

  router.post(
    "/login",
    adminAuthRateLimiter,
    validateBody(AdminLoginSchema),
    adminAuthController.login
  );

  router.post(
    "/mfa/enroll",
    adminAuthRateLimiter,
    adminAuthController.enrollMfa
  );

  router.post(
    "/mfa/verify",
    adminAuthRateLimiter,
    validateBody(MfaVerifySchema),
    adminAuthController.verifyMfa
  );

  router.get("/me", requireAdminAuth, adminAuthController.getMe);
  router.get("/sessions", requireAdminAuth, adminAuthController.listSessions);
  router.delete(
    "/sessions",
    requireAdminAuth,
    adminAuthController.revokeAllSessions
  );
  router.post("/logout", requireAdminAuth, adminAuthController.logout);
  router.post(
    "/step-up",
    requireAdminAuth,
    adminAuthRateLimiter,
    validateBody(StepUpVerifySchema),
    adminAuthController.stepUp
  );
  router.post(
    "/password/change",
    requireAdminAuth,
    requireRecentAdminStepUp(),
    adminAuthRateLimiter,
    validateBody(ChangePasswordSchema),
    adminAuthController.changePassword
  );
  router.delete(
    "/sessions/:sessionId",
    requireAdminAuth,
    adminAuthController.revokeSession
  );

  return router;
}
