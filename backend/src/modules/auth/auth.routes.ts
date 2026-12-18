import { Router } from "express";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { mobileOtpRateLimiter } from "../../common/middleware/rate-limiter.js";
import { validateBody } from "../../common/validation/validate.js";
import { authController } from "./controllers/auth.controller.js";
import {
  DeleteAccountSchema,
  RefreshSchema,
  RequestOtpSchema,
  VerifyOtpSchema,
} from "./validations/auth.validation.js";

export { setTestOtpSink } from "./services/auth.service.js";

export function createMobileAuthRouter(): Router {
  const router = Router();

  router.post(
    "/request-otp",
    mobileOtpRateLimiter,
    validateBody(RequestOtpSchema),
    authController.requestOtp
  );

  router.post(
    "/verify-otp",
    mobileOtpRateLimiter,
    validateBody(VerifyOtpSchema),
    authController.verifyOtp
  );

  router.post("/refresh", validateBody(RefreshSchema), authController.refresh);
  router.post("/logout", requireMobileAuth, authController.logout);

  return router;
}

export function createAccountRouter(): Router {
  const router = Router();

  router.delete(
    "/",
    requireMobileAuth,
    validateBody(DeleteAccountSchema),
    authController.deleteAccount
  );

  return router;
}
