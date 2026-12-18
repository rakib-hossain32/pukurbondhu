import { Router } from "express";
import { z } from "zod";
import { InsufficientStockError, ValidationError, } from "../../common/errors/app-error.js";
import { assertPondInScope, requireFarmAction, } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { runWithIdempotency } from "../../common/middleware/idempotency.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const FeedLogCreateSchema = z.object({
    clientMutationId: z.string().min(4).max(120).optional(),
    pondId: z.string().uuid(),
    feedProductId: z.string().uuid(),
    occurredAt: z.string().datetime(),
    quantity: z.number().positive("পরিমাণ শূন্যের বেশি হতে হবে।"),
    unit: z.enum(["kg"]).default("kg"),
    session: z
        .enum(["morning", "noon", "afternoon", "evening", "MORNING", "NOON", "AFTERNOON", "EVENING"])
        .default("morning"),
    note: z.string().max(400).nullable().optional(),
    overrideReasonBn: z.string().max(240).optional(),
    source: z.string().max(60).optional(),
});
function normalizeSession(val) {
    return val.toUpperCase();
}
export function createFeedRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/farms/:farmId/feed-products", requireFarmAction("feed_read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const products = await prisma.feedProduct.findMany({
                where: { farmId: getUuidParam(req, "farmId"), status: "ACTIVE" },
                orderBy: { nameBn: "asc" },
            });
            res.status(200).json({ feedProducts: products, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/cycles/:cycleId/feed-logs", requireFarmAction("feed_log"), validateBody(FeedLogCreateSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const cycleId = getUuidParam(req, "cycleId");
            const body = req.body;
            const idempKey = req.header("idempotency-key") ?? body.clientMutationId;
            if (req.farmContext.role === "WORKER") {
                assertPondInScope(req.farmContext.assignedPondIds, body.pondId);
            }
            const out = await prisma.$transaction((tx) => runWithIdempotency(tx, {
                scopeKey: `feed_log:${cycleId}`,
                idempotencyKey: idempKey,
                payload: body,
                execute: async () => {
                    const cycle = await tx.cultureCycle.findUniqueOrThrow({
                        where: { id: cycleId },
                    });
                    if (cycle.pondId !== body.pondId) {
                        throw new ValidationError("পুকুর ও চাষ চক্র মিলছে না।", {
                            pondId: "Pond does not belong to cycle",
                        });
                    }
                    const feedProduct = await tx.feedProduct.findFirst({
                        where: { id: body.feedProductId, farmId: cycle.farmId },
                    });
                    if (!feedProduct) {
                        throw new ValidationError("খাদ্য পণ্য পাওয়া যায়নি।", {
                            feedProductId: "Invalid feed product",
                        });
                    }
                    const remaining = Number(feedProduct.remainingKg);
                    if (remaining < body.quantity && !body.overrideReasonBn?.trim()) {
                        throw new InsufficientStockError(`মজুদ পর্যাপ্ত নয় (${remaining} kg বাকি আছে)।`);
                    }
                    const costSnapshot = Number((body.quantity * Number(feedProduct.pricePerKg)).toFixed(2));
                    const feedLog = await tx.feedLog.create({
                        data: {
                            farmId: cycle.farmId,
                            pondId: body.pondId,
                            cycleId,
                            feedProductId: feedProduct.id,
                            feedNameSnapshotBn: feedProduct.nameBn,
                            feedBrandSnapshotBn: feedProduct.brandBn,
                            feedCategorySnapshotBn: feedProduct.categoryBn,
                            occurredAt: new Date(body.occurredAt),
                            feedingSession: normalizeSession(body.session),
                            quantityKg: body.quantity,
                            costSnapshot,
                            recordedByUserId: req.mobileUser.id,
                            recordedByBn: req.mobileUser.displayNameBn,
                            overrideReasonBn: body.overrideReasonBn ?? null,
                            notesBn: body.note ?? "",
                            clientMutationId: body.clientMutationId,
                        },
                    });
                    const nextRemaining = Math.max(0, remaining - body.quantity);
                    await tx.feedProduct.update({
                        where: { id: feedProduct.id },
                        data: {
                            consumedKg: { increment: body.quantity },
                            remainingKg: nextRemaining,
                            version: { increment: 1 },
                        },
                    });
                    const movement = await tx.inventoryMovement.create({
                        data: {
                            farmId: cycle.farmId,
                            feedProductId: feedProduct.id,
                            movementType: "CONSUMPTION",
                            quantityDeltaKg: -body.quantity,
                            unitCost: Number(feedProduct.pricePerKg),
                            referenceType: "FEED_LOG",
                            referenceId: feedLog.id,
                            actorNameBn: req.mobileUser.displayNameBn,
                            occurredAt: new Date(body.occurredAt),
                            reasonBn: body.overrideReasonBn ?? "Daily pond feeding",
                        },
                    });
                    await tx.auditEvent.create({
                        data: {
                            farmId: cycle.farmId,
                            entityType: "FEED_LOG",
                            entityId: feedLog.id,
                            actionBn: "খাদ্য প্রয়োগ নথিভুক্ত",
                            actorUserId: req.mobileUser.id,
                            actorNameBn: req.mobileUser.displayNameBn,
                            reasonBn: "Daily feed recorded",
                            nextJson: {
                                feedProductId: feedProduct.id,
                                quantityKg: body.quantity,
                                costSnapshot,
                            },
                            requestId: req.requestId,
                        },
                    });
                    return {
                        statusCode: 201,
                        body: {
                            id: feedLog.id,
                            clientMutationId: body.clientMutationId ?? null,
                            syncStatus: "SYNCED",
                            inventoryMovementId: movement.id,
                            createdAt: feedLog.createdAt.toISOString(),
                        },
                    };
                },
            }));
            res.status(out.statusCode).json(out.body);
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=feed.routes.js.map