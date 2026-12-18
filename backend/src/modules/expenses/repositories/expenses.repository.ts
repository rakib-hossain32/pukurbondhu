import { PaymentStatus, type Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import type { CreateExpenseInput } from "../validations/expenses.validation.js";

export class ExpensesRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findByFarm(farmId: string) {
    return getPrisma().expense.findMany({
      where: { farmId },
      orderBy: { expenseDate: "desc" },
    });
  }

  findCycleByIdTx(tx: Prisma.TransactionClient, cycleId: string) {
    return tx.cultureCycle.findUnique({
      where: { id: cycleId },
      select: { id: true, farmId: true, pondId: true },
    });
  }

  createExpenseTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      pondId: string | null;
      cycleId: string | null;
      createdById: string;
      createdByBn: string;
      body: CreateExpenseInput;
    }
  ) {
    return tx.expense.create({
      data: {
        farmId: params.farmId,
        pondId: params.pondId,
        cycleId: params.cycleId,
        categoryBn: params.body.categoryBn,
        amount: params.body.amount,
        currency: params.body.currency,
        expenseDate: new Date(params.body.expenseDate),
        paymentDate: params.body.paymentDate
          ? new Date(params.body.paymentDate)
          : undefined,
        supplierBn: params.body.supplierBn,
        paymentStatus: params.body.paymentStatus as PaymentStatus,
        isInventoryPurchase: params.body.isInventoryPurchase,
        notesBn: params.body.notesBn,
        createdById: params.createdById,
        createdByBn: params.createdByBn,
        clientMutationId: params.body.clientMutationId,
      },
    });
  }

  findByIdTx(tx: Prisma.TransactionClient, expenseId: string) {
    return tx.expense.findUnique({ where: { id: expenseId } });
  }

  async markVoidedAtomicTx(
    tx: Prisma.TransactionClient,
    params: {
      expenseId: string;
      expectedVersion: number;
      voidedById: string;
      voidedByBn: string;
      voidReasonBn: string;
    }
  ) {
    const res = await tx.expense.updateMany({
      where: {
        id: params.expenseId,
        voided: false,
        version: params.expectedVersion,
      },
      data: {
        voided: true,
        voidedAt: new Date(),
        voidedById: params.voidedById,
        voidedByBn: params.voidedByBn,
        voidReasonBn: params.voidReasonBn,
        version: { increment: 1 },
      },
    });
    if (res.count === 0) {
      return null;
    }
    return tx.expense.findUniqueOrThrow({ where: { id: params.expenseId } });
  }

  createExpenseAuditEventTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      expenseId: string;
      actionBn: string;
      actorUserId: string;
      actorNameBn: string;
      reasonBn: string;
      previousJson?: Prisma.InputJsonValue;
      nextJson: Prisma.InputJsonValue;
      requestId: string;
    }
  ) {
    return tx.auditEvent.create({
      data: {
        farmId: params.farmId,
        entityType: "EXPENSE",
        entityId: params.expenseId,
        actionBn: params.actionBn,
        actorUserId: params.actorUserId,
        actorNameBn: params.actorNameBn,
        reasonBn: params.reasonBn,
        ...(params.previousJson !== undefined
          ? { previousJson: params.previousJson }
          : {}),
        nextJson: params.nextJson,
        requestId: params.requestId,
      },
    });
  }
}

export const expensesRepository = new ExpensesRepository();
