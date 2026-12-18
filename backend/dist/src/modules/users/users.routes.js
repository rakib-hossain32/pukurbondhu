import { Router } from "express";
import { z } from "zod";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getPrisma } from "../../database/prisma-client.js";
const UpdateProfileSchema = z.object({
    displayNameBn: z.string().min(2).max(100).optional(),
    displayNameEn: z.string().min(2).max(100).optional(),
    locale: z.enum(["bn", "en"]).optional(),
});
export function createUsersRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/me", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const user = await prisma.user.findUniqueOrThrow({
                where: { id: req.mobileUser.id },
                select: {
                    id: true,
                    phone: true,
                    displayNameBn: true,
                    displayNameEn: true,
                    locale: true,
                    activeRole: true,
                    status: true,
                    createdAt: true,
                },
            });
            res.status(200).json({ user, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch("/me", validateBody(UpdateProfileSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const data = req.body;
            const user = await prisma.user.update({
                where: { id: req.mobileUser.id },
                data,
                select: {
                    id: true,
                    phone: true,
                    displayNameBn: true,
                    displayNameEn: true,
                    locale: true,
                    activeRole: true,
                    status: true,
                },
            });
            res.status(200).json({ user, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=users.routes.js.map