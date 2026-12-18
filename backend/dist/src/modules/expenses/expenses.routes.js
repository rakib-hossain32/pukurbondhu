import { Router } from "express";
import { z } from "zod";
import { ConflictError } from "../../common/errors/app-error.js";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { runWithIdempotency } from "../../common/middleware/idempotency.js";
import { validateBody } from "../../common/validation/validate.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
const CreateExpenseSchema = z.object({
    categoryBn: z.string().min(2).max(100),
    amount: z.number().positive(),
    currency: z.literal("BDT").default("BDT"),
    expenseDate: z.string().date(),
    paymentDate: z.string().date().optional(),
    supplierBn: z.string().max(120).default(""),
    paymentStatus: z.enum(["PAID", "PARTIAL", "DUE"]).default("PAID"),
    isInventoryPurchase: z.boolean().default(false),
    notesBn: z.string().max(400).default(""),
    clientMutationId: z.string().min(4).max(120).optional(),
});
const VoidExpenseSchema = z.object({
    voidReasonBn: z.string().min(3, "বাতিলের কারণ উল্লেখ করা বাধ্যতামূলক।").max(300),
});
export function createExpensesRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/farms/:farmId/expenses", requireFarmAction("finance_read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const expenses = await prisma.expense.findMany({
                where: { farmId: getUuidParam(req, "farmId") },
                orderBy: { expenseDate: "desc" },
            });
            res.status(200).json({ expenses, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/cycles/:cycleId/expenses", requireFarmAction("finance_write"), validateBody(CreateExpenseSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const cycleId = getUuidParam(req, "cycleId");
            const body = req.body;
            const idempKey = req.header("idempotency-key") ?? body.clientMutationId;
            const out = await prisma.$transaction((tx) => runWithIdempotency(tx, {
                scopeKey: `expense_create:${cycleId}`,
                idempotencyKey: idempKey,
                payload: body,
                execute: async () => {
                    const cycle = await tx.cultureCycle.findUniqueOrThrow({
                        where: { id: cycleId },
                        select: { id: true, farmId: true, pondId: true },
                    });
                    const expense = await tx.expense.create({
                        data: {
                            farmId: cycle.farmId,
                            pondId: cycle.pondId,
                            cycleId,
                            categoryBn: body.categoryBn,
                            amount: body.amount,
                            currency: body.currency,
                            expenseDate: new Date(body.expenseDate),
                            paymentDate: body.paymentDate
                                ? new Date(body.paymentDate)
                                : undefined,
                            supplierBn: body.supplierBn,
                            paymentStatus: body.paymentStatus,
                            isInventoryPurchase: body.isInventoryPurchase,
                            notesBn: body.notesBn,
                            createdById: req.mobileUser.id,
                            createdByBn: req.mobileUser.displayNameBn,
                            clientMutationId: body.clientMutationId,
                        },
                    });
                    await tx.auditEvent.create({
                        data: {
                            farmId: cycle.farmId,
                            entityType: "EXPENSE",
                            entityId: expense.id,
                            actionBn: "খরচ নথিভুক্ত",
                            actorUserId: req.mobileUser.id,
                            actorNameBn: req.mobileUser.displayNameBn,
                            reasonBn: "Expense recorded",
                            nextJson: { amount: body.amount, categoryBn: body.categoryBn },
                            requestId: req.requestId,
                        },
                    });
                    return { statusCode: 201, body: { expense, requestId: req.requestId } };
                },
            }));
            res.status(out.statusCode).json(out.body);
        }
        catch (err) {
            next(err);
        }
    });
    // Immutable financial correction: soft-void with reason & audit trail instead of hard delete
    router.post("/expenses/:expenseId/void", requireFarmAction("finance_void"), validateBody(VoidExpenseSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const expenseId = getUuidParam(req, "expenseId");
            const { voidReasonBn } = req.body;
            const voidedExpense = await prisma.$transaction(async (tx) => {
                const existing = await tx.expense.findUniqueOrThrow({
                    where: { id: expenseId },
                });
                if (existing.voided) {
                    throw new ConflictError("এই খরচটি ইতিমধ্যেই বাতিল (void) করা হয়েছে।");
                }
                const updated = await tx.expense.update({
                    where: { id: expenseId },
                    data: {
                        voided: true,
                        voidedAt: new Date(),
                        voidedById: req.mobileUser.id,
                        voidedByBn: req.mobileUser.displayNameBn,
                        voidReasonBn,
                        version: { increment: 1 },
                    },
                });
                await tx.auditEvent.create({
                    data: {
                        farmId: existing.farmId,
                        entityType: "EXPENSE",
                        entityId: expenseId,
                        actionBn: "খরচ বাতিল (Void)",
                        actorUserId: req.mobileUser.id,
                        actorNameBn: req.mobileUser.displayNameBn,
                        reasonBn: voidReasonBn,
                        previousJson: { voided: false, amount: existing.amount },
                        nextJson: { voided: true, voidReasonBn },
                        requestId: req.requestId,
                    },
                });
                return updated;
            });
            res.status(200).json({ expense: voidedExpense, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=expenses.routes.js.map