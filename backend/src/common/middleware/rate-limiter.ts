import { rateLimit } from "express-rate-limit";
import type { Request, Response } from "express";
import { env } from "../../config/env.js";

const isTestEnv = env.isTest;

function withRequestId(
  req: Request,
  res: Response,
  _next: unknown,
  options: { statusCode: number; message: unknown }
): void {
  const messageEnvelope =
    typeof options.message === "object" && options.message !== null
      ? options.message
      : { code: "RATE_LIMITED", message: String(options.message) };
  res.status(options.statusCode).json({
    ...messageEnvelope,
    requestId: req.requestId,
  });
}

export const mobileOtpRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: isTestEnv ? 50 : 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: withRequestId,
  message: {
    code: "RATE_LIMITED",
    message: "অতিরিক্ত ওটিপি অনুরোধ। কিছুক্ষণ পর আবার চেষ্টা করুন।",
  },
});

export const adminAuthRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTestEnv ? 60 : 15,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: withRequestId,
  message: {
    code: "RATE_LIMITED",
    message: "Too many authentication attempts. Please retry later.",
  },
});

export const apiGeneralRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isTestEnv ? 500 : 180,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: withRequestId,
  message: {
    code: "RATE_LIMITED",
    message: "Rate limit exceeded.",
  },
});
