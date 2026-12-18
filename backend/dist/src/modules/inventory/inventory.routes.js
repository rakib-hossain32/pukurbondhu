import { Router } from "express";
import { z } from "zod";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const CreateFeedProductSchema = z.object({
    nameBn: z.string().min(1).max(120),
    brandBn: z.string().min(1).max(100),
    feedTypeBn: z.string().min(1).max(100),
    categoryBn: z.string().min(1).max(100),
    openingKg: z.number().nonnegative().default(0),
    minAlertKg: z.number().nonnegative().default(50),
    pricePerKg: z.number().nonnegative(),
    supplierBn: z.string().max(120).default(""),
});
const FeedPurchaseSchema = z.object({
    feedProductId: z.string().uuid(),
    supplierBn: z.string().min(1).max(120),
    purchaseDate: z.string().date(),
    quantityKg: z.number().positive(),
    unitCost: z.number().nonnegative(),
    paymentStatus: z.enum(["PAID", "PARTIAL", "DUE"]).default("PAID"),
    notesBn: z.string().max(400).default(""),
});
const AdjustInventorySchema = z.object({
    feedProductId: z.string().uuid(),
    movementType: z.enum(["RETURN", "TRANSFER_IN", "SPOILAGE", "TRANSFER_OUT", "ADJUSTMENT"]),
    quantityDeltaKg: z.number().refine((v) => v !== 0, "Zero delta is invalid"),
    reasonBn: z.string().min(3).max(240),
});
export function createInventoryRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.post("/farms/:farmId/feed-products", requireFarmAction("inventory_manage"), validateBody(CreateFeedProductSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const body = req.body;
            const product = await prisma.$transaction(async (tx) => {
                const created = await tx.feedProduct.create({
                    data: {
                        farmId,
                        nameBn: body.nameBn,
                        brandBn: body.brandBn,
                        feedTypeBn: body.feedTypeBn,
                        categoryBn: body.categoryBn,
                        openingKg: body.openingKg,
                        remainingKg: body.openingKg,
                        minAlertKg: body.minAlertKg,
                        pricePerKg: body.pricePerKg,
                        supplierBn: body.supplierBn,
                    },
                });
                if (body.openingKg > 0) {
                    await tx.inventoryMovement.create({
                        data: {
                            farmId,
                            feedProductId: created.id,
                            movementType: "OPENING",
                            quantityDeltaKg: body.openingKg,
                            unitCost: body.pricePerKg,
                            referenceType: "FEED_PRODUCT",
                            referenceId: created.id,
                            actorNameBn: req.mobileUser.displayNameBn,
                            reasonBn: "Opening balance",
                        },
                    });
                }
                return created;
            });
            res.status(201).json({ feedProduct: product, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/farms/:farmId/feed-purchases", requireFarmAction("inventory_manage"), validateBody(FeedPurchaseSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const body = req.body;
            const totalCost = Number((body.quantityKg * body.unitCost).toFixed(2));
            const result = await prisma.$transaction(async (tx) => {
                const purchase = await tx.feedPurchase.create({
                    data: {
                        farmId,
                        feedProductId: body.feedProductId,
                        supplierBn: body.supplierBn,
                        purchaseDate: new Date(body.purchaseDate),
                        quantityKg: body.quantityKg,
                        unitCost: body.unitCost,
                        totalCost,
                        paymentStatus: body.paymentStatus,
                        notesBn: body.notesBn,
                        createdByUserId: req.mobileUser.id,
                    },
                });
                await tx.feedProduct.update({
                    where: { id: body.feedProductId },
                    data: {
                        purchasedKg: { increment: body.quantityKg },
                        remainingKg: { increment: body.quantityKg },
                        pricePerKg: body.unitCost,
                        version: { increment: 1 },
                    },
                });
                const movement = await tx.inventoryMovement.create({
                    data: {
                        farmId,
                        feedProductId: body.feedProductId,
                        movementType: "PURCHASE",
                        quantityDeltaKg: body.quantityKg,
                        unitCost: body.unitCost,
                        referenceType: "FEED_PURCHASE",
                        referenceId: purchase.id,
                        actorNameBn: req.mobileUser.displayNameBn,
                        reasonBn: `Purchase from ${body.supplierBn}`,
                    },
                });
                return { purchase, movement };
            });
            res.status(201).json({ ...result, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/farms/:farmId/inventory/adjust", requireFarmAction("inventory_manage"), validateBody(AdjustInventorySchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const body = req.body;
            const movement = await prisma.$transaction(async (tx) => {
                const product = await tx.feedProduct.findFirstOrThrow({
                    where: { id: body.feedProductId, farmId },
                });
                const nextRemaining = Math.max(0, Number(product.remainingKg) + body.quantityDeltaKg);
                await tx.feedProduct.update({
                    where: { id: product.id },
                    data: {
                        adjustedKg: { increment: body.quantityDeltaKg },
                        remainingKg: nextRemaining,
                        version: { increment: 1 },
                    },
                });
                return tx.inventoryMovement.create({
                    data: {
                        farmId,
                        feedProductId: product.id,
                        movementType: body.movementType,
                        quantityDeltaKg: body.quantityDeltaKg,
                        unitCost: Number(product.pricePerKg),
                        referenceType: "MANUAL_ADJUSTMENT",
                        actorNameBn: req.mobileUser.displayNameBn,
                        reasonBn: body.reasonBn,
                    },
                });
            });
            res.status(201).json({ movement, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=inventory.routes.js.map