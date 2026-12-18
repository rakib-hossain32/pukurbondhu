import { Router } from "express";
import { z } from "zod";
import { ValidationError } from "../../common/errors/app-error.js";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const CreateSaleSchema = z.object({
    buyerNameBn: z.string().min(2).max(120),
    buyerPhone: z.string().max(24).default(""),
    speciesBn: z.string().min(1).max(100),
    fishCount: z.number().int().nonnegative().default(0),
    weightKg: z.number().positive(),
    pricePerKg: z.number().nonnegative(),
    deductions: z.number().nonnegative().default(0),
    initialReceivedAmount: z.number().nonnegative().default(0),
    paymentMethod: z.enum(["CASH", "BKASH", "NAGAD", "BANK", "OTHER"]).default("CASH"),
    referenceNo: z.string().max(100).default(""),
    saleDate: z.string().date(),
    dueDate: z.string().date().optional(),
    notesBn: z.string().max(400).default(""),
});
export function createSalesRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.post("/harvests/:harvestId/sales", requireFarmAction("finance_write"), validateBody(CreateSaleSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const harvestId = getUuidParam(req, "harvestId");
            const body = req.body;
            const result = await prisma.$transaction(async (tx) => {
                const harvest = await tx.harvest.findUniqueOrThrow({
                    where: { id: harvestId },
                });
                const grossAmount = Number((body.weightKg * body.pricePerKg).toFixed(2));
                if (body.deductions > grossAmount) {
                    throw new ValidationError("বাদ দেওয়া টাকা মোট মূল্যের বেশি হতে পারে না।", {
                        deductions: "Deductions cannot exceed gross amount",
                    });
                }
                const netTotal = Number((grossAmount - body.deductions).toFixed(2));
                if (body.initialReceivedAmount > netTotal) {
                    throw new ValidationError("জমা টাকা মোট বিলের বেশি হতে পারে না।", {
                        initialReceivedAmount: "Received amount cannot exceed net total",
                    });
                }
                const dueAmount = Number((netTotal - body.initialReceivedAmount).toFixed(2));
                const sale = await tx.sale.create({
                    data: {
                        farmId: harvest.farmId,
                        pondId: harvest.pondId,
                        cycleId: harvest.cycleId,
                        harvestId: harvest.id,
                        buyerNameBn: body.buyerNameBn,
                        buyerPhone: body.buyerPhone,
                        speciesBn: body.speciesBn,
                        fishCount: body.fishCount,
                        weightKg: body.weightKg,
                        pricePerKg: body.pricePerKg,
                        grossAmount,
                        deductions: body.deductions,
                        netTotal,
                        receivedAmount: body.initialReceivedAmount,
                        dueAmount,
                        saleDate: new Date(body.saleDate),
                        dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
                        notesBn: body.notesBn,
                    },
                });
                let initialPayment = null;
                if (body.initialReceivedAmount > 0) {
                    initialPayment = await tx.payment.create({
                        data: {
                            farmId: harvest.farmId,
                            saleId: sale.id,
                            amount: body.initialReceivedAmount,
                            paymentDate: new Date(body.saleDate),
                            method: body.paymentMethod,
                            referenceNo: body.referenceNo,
                            notesBn: "Sale initial receipt",
                            recordedByUserId: req.mobileUser.id,
                            recordedByBn: req.mobileUser.displayNameBn,
                        },
                    });
                }
                await tx.auditEvent.create({
                    data: {
                        farmId: harvest.farmId,
                        entityType: "SALE",
                        entityId: sale.id,
                        actionBn: "বিক্রি রেকর্ড",
                        actorUserId: req.mobileUser.id,
                        actorNameBn: req.mobileUser.displayNameBn,
                        reasonBn: "Sale created",
                        nextJson: { netTotal, receivedAmount: body.initialReceivedAmount, dueAmount },
                        requestId: req.requestId,
                    },
                });
                return { sale, initialPayment };
            });
            res.status(201).json({ ...result, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=sales.routes.js.map