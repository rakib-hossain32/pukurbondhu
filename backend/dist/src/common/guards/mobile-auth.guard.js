import { getPrisma } from "../../database/prisma-client.js";
import { ForbiddenError, UnauthorizedError } from "../errors/app-error.js";
import { verifyMobileAccessToken } from "../security/crypto.js";
export async function requireMobileAuth(req, _res, next) {
    try {
        const authHeader = req.header("authorization");
        if (!authHeader?.startsWith("Bearer ")) {
            throw new UnauthorizedError("মোবাইল অ্যাক্সেস টোকেন পাওয়া যায়নি।");
        }
        const token = authHeader.slice(7).trim();
        if (!token) {
            throw new UnauthorizedError("খালি অ্যাক্সেস টোকেন গ্রহণযোগ্য নয়।");
        }
        let claims;
        try {
            claims = await verifyMobileAccessToken(token);
        }
        catch {
            throw new UnauthorizedError("অবৈধ বা মেয়াদোত্তীর্ণ মোবাইল টোকেন।", "INVALID_TOKEN");
        }
        const prisma = getPrisma();
        const session = await prisma.userSession.findUnique({
            where: { id: claims.sessionId },
            include: { user: true },
        });
        if (!session ||
            session.userId !== claims.sub ||
            session.expiresAt <= new Date()) {
            throw new UnauthorizedError("সেশন বাতিল বা মেয়াদোত্তীর্ণ হয়েছে।", "SESSION_REVOKED");
        }
        if (session.user.status !== "ACTIVE") {
            throw new ForbiddenError("এই ব্যবহারকারীর অ্যাকাউন্ট স্থগিত বা নিষ্ক্রিয় রয়েছে।", "ACCOUNT_INACTIVE");
        }
        if (session.revokedAt !== null) {
            throw new UnauthorizedError("সেশন বাতিল বা মেয়াদোত্তীর্ণ হয়েছে।", "SESSION_REVOKED");
        }
        req.mobileUser = {
            id: session.user.id,
            phone: session.user.phone,
            displayNameBn: session.user.displayNameBn,
            displayNameEn: session.user.displayNameEn,
            locale: session.user.locale,
            sessionId: session.id,
        };
        next();
    }
    catch (err) {
        next(err);
    }
}
//# sourceMappingURL=mobile-auth.guard.js.map