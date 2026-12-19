import { rateLimit } from "express-rate-limit";
import { env } from "../../config/env.js";
const isTestEnv = env.isTest;
export const mobileOtpRateLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: isTestEnv ? 50 : 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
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
    message: {
        code: "RATE_LIMITED",
        message: "Rate limit exceeded.",
    },
});
//# sourceMappingURL=rate-limiter.js.map