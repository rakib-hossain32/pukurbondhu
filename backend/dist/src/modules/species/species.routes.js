import { Router } from "express";
import { getPrisma } from "../../database/prisma-client.js";
export function createSpeciesRouter() {
    const router = Router();
    router.get("/", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const species = await prisma.species.findMany({
                where: { isPublished: true, status: "ACTIVE" },
                orderBy: { nameEn: "asc" },
            });
            res.status(200).json({ species, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=species.routes.js.map