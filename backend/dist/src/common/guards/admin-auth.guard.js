import { getPrisma } from "../../database/prisma-client.js";
import { ForbiddenError, UnauthorizedError } from "../errors/app-error.js";
import { hashOpaqueToken, verifyAdminToken } from "../security/crypto.js";
export async function requireAdminAuth(req, _res, next) {
    try {
        const authHeader = req.header("authorization");
        if (!authHeader?.startsWith("Bearer ")) {
            throw new UnauthorizedError("Admin authentication token required.", "ADMIN_UNAUTHORIZED");
        }
        const token = authHeader.slice(7).trim();
        if (!token) {
            throw new UnauthorizedError("Empty admin bearer token.", "ADMIN_UNAUTHORIZED");
        }
        let claims;
        try {
            claims = await verifyAdminToken(token);
        }
        catch {
            throw new UnauthorizedError("Invalid or expired admin token.", "ADMIN_INVALID_TOKEN");
        }
        if (claims.tokenType !== "admin_access") {
            throw new ForbiddenError("MFA challenge token cannot access protected admin endpoints.", "MFA_VERIFICATION_REQUIRED");
        }
        const prisma = getPrisma();
        const tokenHash = hashOpaqueToken(token);
        const session = await prisma.adminSession.findUnique({
            where: { id: claims.sessionId },
            include: {
                admin: {
                    include: {
                        role: {
                            include: {
                                permissions: {
                                    include: { permission: true },
                                },
                            },
                        },
                        mfa: true,
                    },
                },
            },
        });
        if (!session ||
            session.adminId !== claims.sub ||
            session.tokenHash !== tokenHash ||
            session.revokedAt !== null ||
            session.expiresAt <= new Date()) {
            throw new UnauthorizedError("Admin session has expired or been revoked.", "ADMIN_SESSION_REVOKED");
        }
        if (session.admin.status !== "ACTIVE") {
            throw new ForbiddenError("Administrator account is suspended or locked.", "ADMIN_ACCOUNT_INACTIVE");
        }
        if (session.admin.role.requiresMfa) {
            if (!session.admin.mfa?.isEnabled || !session.mfaVerified || !claims.mfaVerified) {
                throw new ForbiddenError("Multi-factor authentication verification is mandatory for this privileged role.", "MFA_REQUIRED");
            }
        }
        req.adminUser = {
            id: session.admin.id,
            email: session.admin.email,
            displayName: session.admin.displayName,
            roleId: session.admin.roleId,
            roleCode: session.admin.role.code,
            requiresMfa: session.admin.role.requiresMfa,
            mfaVerified: session.mfaVerified,
            sessionId: session.id,
            permissions: new Set(session.admin.role.permissions.map((rp) => rp.permission.code)),
        };
        next();
    }
    catch (err) {
        next(err);
    }
}
//# sourceMappingURL=admin-auth.guard.js.map