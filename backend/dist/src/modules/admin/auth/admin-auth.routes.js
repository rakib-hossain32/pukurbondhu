import { Router } from "express";
import { z } from "zod";
import { AuditResult } from "../../../../generated/prisma/client.js";
import { ForbiddenError, NotFoundError, UnauthorizedError, } from "../../../common/errors/app-error.js";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { adminAuthRateLimiter } from "../../../common/middleware/rate-limiter.js";
import { decryptMfaSecret, encryptMfaSecret, generateRandomToken, generateTotpEnrollment, hashIpAddress, hashOpaqueToken, signAdminToken, verifyAdminToken, verifyPassword, verifyTotpCode, } from "../../../common/security/crypto.js";
import { validateBody } from "../../../common/validation/validate.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { getPrisma } from "../../../database/prisma-client.js";
import { writeAdminAuditLog } from "../audit-logs/audit-writer.js";
const AdminLoginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8),
});
const MfaVerifySchema = z.object({
    code: z.string().min(6).max(32),
});
function sanitizeAdminProfile(admin) {
    return {
        id: admin.id,
        email: admin.email,
        displayName: admin.displayName,
        roleCode: admin.role.code,
        requiresMfa: admin.role.requiresMfa,
        permissions: admin.role.permissions?.map((rp) => rp.permission.code) ?? [],
    };
}
async function extractChallengeClaims(authHeader) {
    if (!authHeader?.startsWith("Bearer ")) {
        throw new UnauthorizedError("Admin MFA token required.");
    }
    const token = authHeader.slice(7).trim();
    const claims = await verifyAdminToken(token).catch(() => {
        throw new UnauthorizedError("Invalid or expired MFA token.");
    });
    return claims;
}
export function createAdminAuthRouter() {
    const router = Router();
    router.post("/login", adminAuthRateLimiter, validateBody(AdminLoginSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const { email, password } = req.body;
            const normalizedEmail = email.trim().toLowerCase();
            const admin = await prisma.adminAccount.findUnique({
                where: { email: normalizedEmail },
                include: {
                    role: {
                        include: {
                            permissions: { include: { permission: true } },
                        },
                    },
                    mfa: true,
                },
            });
            if (!admin) {
                await writeAdminAuditLog({
                    adminId: null,
                    action: "ADMIN_LOGIN_FAILED",
                    targetType: "admin_account",
                    targetId: normalizedEmail,
                    reason: "Unknown email login attempt",
                    requestId: req.requestId,
                    ip: req.ip,
                    result: AuditResult.FAILURE,
                });
                throw new UnauthorizedError("Invalid administrator credentials.", "ADMIN_BAD_CREDENTIALS");
            }
            if (admin.status !== "ACTIVE") {
                throw new ForbiddenError("Administrator account is inactive.", "ADMIN_ACCOUNT_INACTIVE");
            }
            if (admin.lockedUntil && admin.lockedUntil > new Date()) {
                throw new ForbiddenError("Administrator account temporarily locked due to repeated failed attempts.", "ADMIN_LOCKED");
            }
            const validPassword = verifyPassword(password, admin.passwordHash);
            if (!validPassword) {
                const nextAttempts = admin.failedLoginAttempts + 1;
                const lockedUntil = nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
                await prisma.adminAccount.update({
                    where: { id: admin.id },
                    data: {
                        failedLoginAttempts: nextAttempts,
                        lockedUntil,
                    },
                });
                await writeAdminAuditLog({
                    adminId: admin.id,
                    action: lockedUntil ? "ADMIN_LOGIN_LOCKED" : "ADMIN_LOGIN_FAILED",
                    targetType: "admin_account",
                    targetId: admin.id,
                    reason: "Password verification failed",
                    requestId: req.requestId,
                    ip: req.ip,
                    result: AuditResult.FAILURE,
                });
                throw new UnauthorizedError("Invalid administrator credentials.", "ADMIN_BAD_CREDENTIALS");
            }
            await prisma.adminAccount.update({
                where: { id: admin.id },
                data: { failedLoginAttempts: 0, lockedUntil: null },
            });
            const mustCompleteMfa = admin.role.requiresMfa || Boolean(admin.mfa?.isEnabled);
            if (mustCompleteMfa) {
                const session = await prisma.adminSession.create({
                    data: {
                        adminId: admin.id,
                        tokenHash: hashOpaqueToken(generateRandomToken(32)),
                        mfaVerified: false,
                        ipHash: hashIpAddress(req.ip),
                        userAgent: (req.header("user-agent") ?? "").slice(0, 200),
                        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
                    },
                });
                const challengeToken = await signAdminToken({
                    sub: admin.id,
                    sessionId: session.id,
                    roleCode: admin.role.code,
                    mfaVerified: false,
                    tokenType: "admin_mfa_challenge",
                });
                await writeAdminAuditLog({
                    adminId: admin.id,
                    action: "ADMIN_PASSWORD_VERIFIED_MFA_PENDING",
                    targetType: "admin_session",
                    targetId: session.id,
                    reason: "MFA challenge issued",
                    requestId: req.requestId,
                    ip: req.ip,
                });
                res.status(200).json({
                    requiresMfa: true,
                    mfaEnrolled: Boolean(admin.mfa?.isEnabled),
                    challengeToken,
                    expiresInSeconds: 300,
                    requestId: req.requestId,
                });
                return;
            }
            // Standard non-privileged login when MFA is neither required nor enrolled
            const pendingSession = await prisma.adminSession.create({
                data: {
                    adminId: admin.id,
                    tokenHash: hashOpaqueToken(generateRandomToken(32)),
                    mfaVerified: false,
                    ipHash: hashIpAddress(req.ip),
                    userAgent: (req.header("user-agent") ?? "").slice(0, 200),
                    expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000),
                },
            });
            const accessToken = await signAdminToken({
                sub: admin.id,
                sessionId: pendingSession.id,
                roleCode: admin.role.code,
                mfaVerified: false,
                tokenType: "admin_access",
            }, "8h");
            await prisma.adminSession.update({
                where: { id: pendingSession.id },
                data: { tokenHash: hashOpaqueToken(accessToken) },
            });
            await prisma.adminAccount.update({
                where: { id: admin.id },
                data: { lastLoginAt: new Date() },
            });
            await writeAdminAuditLog({
                adminId: admin.id,
                action: "ADMIN_LOGIN_SUCCESS",
                targetType: "admin_session",
                targetId: pendingSession.id,
                reason: "Password authentication succeeded",
                requestId: req.requestId,
                ip: req.ip,
            });
            res.status(200).json({
                requiresMfa: false,
                accessToken,
                sessionId: pendingSession.id,
                admin: sanitizeAdminProfile(admin),
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/mfa/enroll", adminAuthRateLimiter, async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const claims = await extractChallengeClaims(req.header("authorization"));
            const admin = await prisma.adminAccount.findUniqueOrThrow({
                where: { id: claims.sub },
                include: { mfa: true },
            });
            if (admin.mfa?.isEnabled) {
                throw new ForbiddenError("MFA is already active for this administrator.");
            }
            const { secretBase32, otpauthUri } = generateTotpEnrollment(admin.email);
            const recoveryCodes = Array.from({ length: 4 }, () => generateRandomToken(6).toUpperCase());
            const recoveryCodeHashes = recoveryCodes.map((rc) => hashOpaqueToken(rc));
            await prisma.adminMFA.upsert({
                where: { adminId: admin.id },
                update: {
                    secretEncrypted: encryptMfaSecret(secretBase32),
                    isEnabled: false,
                    recoveryCodeHashes,
                },
                create: {
                    adminId: admin.id,
                    secretEncrypted: encryptMfaSecret(secretBase32),
                    isEnabled: false,
                    recoveryCodeHashes,
                },
            });
            await writeAdminAuditLog({
                adminId: admin.id,
                action: "ADMIN_MFA_ENROLL_STARTED",
                targetType: "admin_mfa",
                targetId: admin.id,
                reason: "Administrator initiated TOTP MFA enrollment",
                requestId: req.requestId,
                ip: req.ip,
            });
            res.status(200).json({
                otpauthUri,
                secretBase32,
                recoveryCodes,
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/mfa/verify", adminAuthRateLimiter, validateBody(MfaVerifySchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const claims = await extractChallengeClaims(req.header("authorization"));
            const { code } = req.body;
            const session = await prisma.adminSession.findUnique({
                where: { id: claims.sessionId },
                include: {
                    admin: {
                        include: {
                            role: {
                                include: {
                                    permissions: { include: { permission: true } },
                                },
                            },
                            mfa: true,
                        },
                    },
                },
            });
            if (!session ||
                session.adminId !== claims.sub ||
                session.revokedAt !== null ||
                session.expiresAt <= new Date()) {
                throw new UnauthorizedError("MFA challenge session is invalid or expired.");
            }
            const mfa = session.admin.mfa;
            if (!mfa) {
                throw new ForbiddenError("MFA enrollment must be initialized first.");
            }
            const secret = decryptMfaSecret(mfa.secretEncrypted);
            const totpValid = verifyTotpCode(secret, code);
            const recoveryHash = hashOpaqueToken(code.trim().toUpperCase());
            const recoveryIdx = mfa.recoveryCodeHashes.indexOf(recoveryHash);
            const recoveryValid = recoveryIdx !== -1;
            if (!totpValid && !recoveryValid) {
                await writeAdminAuditLog({
                    adminId: session.admin.id,
                    action: "ADMIN_MFA_FAILED",
                    targetType: "admin_session",
                    targetId: session.id,
                    reason: "Invalid TOTP or recovery code submitted",
                    requestId: req.requestId,
                    ip: req.ip,
                    result: AuditResult.FAILURE,
                });
                throw new UnauthorizedError("Invalid MFA verification code.", "MFA_INVALID_CODE");
            }
            const nextAccessToken = await signAdminToken({
                sub: session.admin.id,
                sessionId: session.id,
                roleCode: session.admin.role.code,
                mfaVerified: true,
                tokenType: "admin_access",
            }, "8h");
            await prisma.$transaction(async (tx) => {
                const remainingRecovery = recoveryValid
                    ? mfa.recoveryCodeHashes.filter((_, i) => i !== recoveryIdx)
                    : mfa.recoveryCodeHashes;
                await tx.adminMFA.update({
                    where: { id: mfa.id },
                    data: {
                        isEnabled: true,
                        verifiedAt: mfa.verifiedAt ?? new Date(),
                        recoveryCodeHashes: remainingRecovery,
                    },
                });
                await tx.adminSession.update({
                    where: { id: session.id },
                    data: {
                        mfaVerified: true,
                        tokenHash: hashOpaqueToken(nextAccessToken),
                        expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000),
                    },
                });
                await tx.adminAccount.update({
                    where: { id: session.admin.id },
                    data: { lastLoginAt: new Date() },
                });
            });
            await writeAdminAuditLog({
                adminId: session.admin.id,
                action: "ADMIN_MFA_VERIFIED",
                targetType: "admin_session",
                targetId: session.id,
                reason: recoveryValid
                    ? "Admin verified MFA using single-use recovery code"
                    : "Admin verified TOTP MFA",
                requestId: req.requestId,
                ip: req.ip,
            });
            res.status(200).json({
                accessToken: nextAccessToken,
                sessionId: session.id,
                admin: sanitizeAdminProfile(session.admin),
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/me", requireAdminAuth, async (req, res) => {
        const admin = req.adminUser;
        res.status(200).json({
            admin: {
                id: admin.id,
                email: admin.email,
                displayName: admin.displayName,
                roleCode: admin.roleCode,
                requiresMfa: admin.requiresMfa,
                mfaVerified: admin.mfaVerified,
                permissions: Array.from(admin.permissions),
            },
            requestId: req.requestId,
        });
    });
    router.get("/sessions", requireAdminAuth, async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const sessions = await prisma.adminSession.findMany({
                where: { adminId: req.adminUser.id },
                select: {
                    id: true,
                    mfaVerified: true,
                    userAgent: true,
                    expiresAt: true,
                    revokedAt: true,
                    revocationReason: true,
                    createdAt: true,
                },
                orderBy: { createdAt: "desc" },
                take: 25,
            });
            res.status(200).json({ sessions, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/logout", requireAdminAuth, async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const sessionId = req.adminUser.sessionId;
            await prisma.adminSession.update({
                where: { id: sessionId },
                data: { revokedAt: new Date(), revocationReason: "Administrator logout" },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "ADMIN_LOGOUT",
                targetType: "admin_session",
                targetId: sessionId,
                reason: "Administrator logged out",
                requestId: req.requestId,
                ip: req.ip,
            });
            res.status(200).json({ success: true, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.delete("/sessions/:sessionId", requireAdminAuth, async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const targetSessionId = getUuidParam(req, "sessionId");
            const existing = await prisma.adminSession.findUnique({
                where: { id: targetSessionId },
            });
            if (!existing) {
                throw new NotFoundError("Admin session not found.");
            }
            if (existing.adminId !== req.adminUser.id &&
                !req.adminUser.permissions.has("admin.staff.manage")) {
                throw new ForbiddenError("Cannot revoke another administrator's session.");
            }
            await prisma.adminSession.update({
                where: { id: targetSessionId },
                data: {
                    revokedAt: new Date(),
                    revocationReason: `Revoked by ${req.adminUser.email}`,
                },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "ADMIN_SESSION_REVOKED",
                targetType: "admin_session",
                targetId: targetSessionId,
                reason: "Explicit session revocation",
                requestId: req.requestId,
                ip: req.ip,
            });
            res.status(200).json({ success: true, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=admin-auth.routes.js.map