import { Router } from "express";
import { z } from "zod";
import { ConflictError, ValidationError } from "../../common/errors/app-error.js";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const RecordPaymentSchema = z.object({
    amount: z.number().positive(),
    paymentDate: z.string().date(),
    method: z.enum(["CASH", "BKASH", "NAGAD", "BANK", "OTHER"]).default("CASH"),
    referenceNo: z.string().max(100).default(""),
    notesBn: z.string().max(400).default(""),
});
export function createPaymentsRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.post("/sales/:saleId/payments", requireFarmAction("finance_write"), validateBody(RecordPaymentSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const saleId = getUuidParam(req, "saleId");
            const body = req.body;
            const result = await prisma.$transaction(async (tx) => {
                const sale = await tx.sale.findUniqueOrThrow({ where: { id: saleId } });
                if (sale.voided) {
                    throw new ConflictError("বাতিল বিক্রির বিপরীতে পেমেন্ট নেওয়া যাবে না।");
                }
                const currentDue = Number(sale.dueAmount);
                if (body.amount > currentDue) {
                    throw new ValidationError(`বকেয়া ৳${currentDue} এর বেশি জমা দেওয়া যাবে না।`, {
                        amount: "Amount exceeds remaining due balance",
                    });
                }
                const payment = await tx.payment.create({
                    data: {
                        farmId: sale.farmId,
                        saleId: sale.id,
                        amount: body.amount,
                        paymentDate: new Date(body.paymentDate),
                        method: body.method,
                        referenceNo: body.referenceNo,
                        notesBn: body.notesBn,
                        recordedByUserId: req.mobileUser.id,
                        recordedByBn: req.mobileUser.displayNameBn,
                    },
                });
                const nextReceived = Number((Number(sale.receivedAmount) + body.amount).toFixed(2));
                const nextDue = Number((Number(sale.netTotal) - nextReceived).toFixed(2));
                const updatedSale = await tx.sale.update({
                    where: { id: sale.id },
                    data: {
                        receivedAmount: nextReceived,
                        dueAmount: Math.max(0, nextDue),
                        version: { increment: 1 },
                    },
                });
                await tx.auditEvent.create({
                    data: {
                        farmId: sale.farmId,
                        entityType: "PAYMENT",
                        entityId: payment.id,
                        actionBn: "বিক্রি পেমেন্ট আদায়",
                        actorUserId: req.mobileUser.id,
                        actorNameBn: req.mobileUser.displayNameBn,
                        reasonBn: "Payment recorded",
                        previousJson: { dueAmount: currentDue },
                        nextJson: { amount: body.amount, dueAmount: updatedSale.dueAmount },
                        requestId: req.requestId,
                    },
                });
                return { payment, sale: updatedSale };
            });
            res.status(201).json({ ...result, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=payments.routes.js.map