import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { getPrisma } from "../../database/prisma-client.js";
import { AppError, ForbiddenError, UnauthorizedError, } from "../../common/errors/app-error.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { mobileOtpRateLimiter } from "../../common/middleware/rate-limiter.js";
import { generateRandomToken, hashIpAddress, hashOpaqueToken, signMobileAccessToken, } from "../../common/security/crypto.js";
import { validateBody } from "../../common/validation/validate.js";
const BD_PHONE_REGEX = /^\+8801[3-9]\d{8}$/;
let testOtpSink = null;
/** Registers an in-memory test delivery hook; production never returns OTP codes in JSON. */
export function setTestOtpSink(sink) {
    testOtpSink = sink;
}
const RequestOtpSchema = z.object({
    phone: z.string().regex(BD_PHONE_REGEX, "বাংলাদেশি মোবাইল নম্বর (+8801XXXXXXXXX) দিন।"),
    purpose: z.enum(["LOGIN", "ACCOUNT_DELETE"]).default("LOGIN"),
});
const VerifyOtpSchema = z.object({
    challengeId: z.string().uuid(),
    phone: z.string().regex(BD_PHONE_REGEX),
    code: z.string().regex(/^\d{6}$/),
    deviceId: z.string().min(3).max(120).default("android-device"),
    displayNameBn: z.string().min(2).max(100).optional(),
    displayNameEn: z.string().min(2).max(100).optional(),
});
const RefreshSchema = z.object({
    refreshToken: z.string().min(16),
});
export function createMobileAuthRouter() {
    const router = Router();
    router.post("/request-otp", mobileOtpRateLimiter, validateBody(RequestOtpSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const { phone, purpose } = req.body;
            const otpCode = String(crypto.randomInt(100000, 1000000));
            const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
            const challenge = await prisma.otpChallenge.create({
                data: {
                    phone,
                    codeHash: hashOpaqueToken(`${phone}:${otpCode}`),
                    purpose,
                    expiresAt,
                    requestIpHash: hashIpAddress(req.ip),
                },
            });
            if (env.nodeEnv === "test" && testOtpSink) {
                testOtpSink(phone, otpCode);
            }
            res.status(200).json({
                challengeId: challenge.id,
                expiresAt: challenge.expiresAt.toISOString(),
                deliveryStatus: env.integrations.smsOtpConfigured
                    ? "SENT"
                    : "NOT_CONFIGURED",
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/verify-otp", mobileOtpRateLimiter, validateBody(VerifyOtpSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const { challengeId, phone, code, deviceId, displayNameBn, displayNameEn } = req.body;
            const challenge = await prisma.otpChallenge.findUnique({
                where: { id: challengeId },
            });
            if (!challenge ||
                challenge.phone !== phone ||
                challenge.consumedAt !== null ||
                challenge.expiresAt <= new Date()) {
                throw new UnauthorizedError("ওটিপি কোডের মেয়াদ শেষ বা অবৈধ।", "OTP_INVALID");
            }
            if (challenge.attempts >= 5) {
                throw new ForbiddenError("অতিরিক্ত ভুল ওটিপি চেষ্টায় চ্যালেঞ্জ লক হয়েছে।", "OTP_LOCKED");
            }
            const expectedHash = hashOpaqueToken(`${phone}:${code}`);
            if (challenge.codeHash !== expectedHash) {
                await prisma.otpChallenge.update({
                    where: { id: challenge.id },
                    data: { attempts: { increment: 1 } },
                });
                throw new UnauthorizedError("ভুল ওটিপি কোড প্রদান করা হয়েছে।", "OTP_MISMATCH");
            }
            const result = await prisma.$transaction(async (tx) => {
                await tx.otpChallenge.update({
                    where: { id: challenge.id },
                    data: { consumedAt: new Date() },
                });
                const user = await tx.user.upsert({
                    where: { phone },
                    update: {
                        lastActiveAt: new Date(),
                        ...(displayNameBn ? { displayNameBn } : {}),
                        ...(displayNameEn ? { displayNameEn } : {}),
                    },
                    create: {
                        phone,
                        displayNameBn: displayNameBn ?? "খামার ব্যবহারকারী",
                        displayNameEn: displayNameEn ?? "Farm Operator",
                        lastActiveAt: new Date(),
                    },
                });
                if (user.status !== "ACTIVE") {
                    throw new ForbiddenError("এই অ্যাকাউন্টটি সক্রিয় নয়।", "ACCOUNT_INACTIVE");
                }
                // Bind any pending farm invitations sent to this verified phone number
                await tx.farmMember.updateMany({
                    where: { phone, userId: null, inviteStatus: "PENDING" },
                    data: { userId: user.id, inviteStatus: "ACCEPTED" },
                });
                const refreshToken = generateRandomToken(36);
                const session = await tx.userSession.create({
                    data: {
                        userId: user.id,
                        deviceId,
                        refreshTokenHash: hashOpaqueToken(refreshToken),
                        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                    },
                });
                const accessToken = await signMobileAccessToken({
                    sub: user.id,
                    sessionId: session.id,
                });
                return { user, session, accessToken, refreshToken };
            });
            res.status(200).json({
                accessToken: result.accessToken,
                refreshToken: result.refreshToken,
                sessionId: result.session.id,
                user: {
                    id: result.user.id,
                    phone: result.user.phone,
                    displayNameBn: result.user.displayNameBn,
                    displayNameEn: result.user.displayNameEn,
                    locale: result.user.locale,
                    activeRole: result.user.activeRole,
                },
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/refresh", validateBody(RefreshSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const { refreshToken } = req.body;
            const existing = await prisma.userSession.findUnique({
                where: { refreshTokenHash: hashOpaqueToken(refreshToken) },
                include: { user: true },
            });
            if (!existing ||
                existing.revokedAt !== null ||
                existing.expiresAt <= new Date() ||
                existing.user.status !== "ACTIVE") {
                throw new UnauthorizedError("রিফ্রেশ টোকেন অবৈধ বা বাতিল।", "SESSION_REVOKED");
            }
            const newRefreshToken = generateRandomToken(36);
            const updated = await prisma.userSession.update({
                where: { id: existing.id },
                data: {
                    refreshTokenHash: hashOpaqueToken(newRefreshToken),
                    lastSeenAt: new Date(),
                },
            });
            const accessToken = await signMobileAccessToken({
                sub: existing.userId,
                sessionId: updated.id,
            });
            res.status(200).json({
                accessToken,
                refreshToken: newRefreshToken,
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/logout", requireMobileAuth, async (req, res, next) => {
        try {
            const prisma = getPrisma();
            if (!req.mobileUser) {
                throw new UnauthorizedError();
            }
            await prisma.userSession.update({
                where: { id: req.mobileUser.sessionId },
                data: { revokedAt: new Date() },
            });
            res.status(200).json({ success: true, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
export function createAccountRouter() {
    const router = Router();
    const DeleteAccountSchema = z.object({
        reason: z.string().min(4).max(400).default("User requested deletion"),
    });
    router.delete("/", requireMobileAuth, validateBody(DeleteAccountSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const userId = req.mobileUser?.id;
            if (!userId) {
                throw new UnauthorizedError();
            }
            const { reason } = req.body;
            const existingPending = await prisma.accountDeletionRequest.findFirst({
                where: { userId, status: "PENDING" },
            });
            if (existingPending) {
                throw new AppError(409, "DELETION_ALREADY_REQUESTED", "ইতিমধ্যেই অ্যাকাউন্ট মুছে ফেলার আবেদন প্রক্রিয়াধীন আছে।");
            }
            const scheduledEraseAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
            const requestRecord = await prisma.$transaction(async (tx) => {
                const created = await tx.accountDeletionRequest.create({
                    data: {
                        userId,
                        reason,
                        status: "PENDING",
                        scheduledEraseAt,
                    },
                });
                await tx.user.update({
                    where: { id: userId },
                    data: { status: "DELETION_PENDING" },
                });
                await tx.userSession.updateMany({
                    where: { userId, revokedAt: null },
                    data: { revokedAt: new Date() },
                });
                return created;
            });
            res.status(202).json({
                requestId: req.requestId,
                deletionRequestId: requestRecord.id,
                status: requestRecord.status,
                scheduledEraseAt: requestRecord.scheduledEraseAt?.toISOString(),
            });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=auth.routes.js.map