import type { Expense } from "../../../../generated/prisma/client.js";
import type { ExpenseDto } from "../dto/expenses.dto.js";

export function toExpenseDto(expense: Expense): ExpenseDto {
  return {
    id: expense.id,
    farmId: expense.farmId,
    pondId: expense.pondId,
    cycleId: expense.cycleId,
    categoryBn: expense.categoryBn,
    amount: Number(expense.amount),
    currency: expense.currency,
    expenseDate: expense.expenseDate,
    paymentDate: expense.paymentDate,
    supplierBn: expense.supplierBn,
    paymentStatus: expense.paymentStatus,
    isInventoryPurchase: expense.isInventoryPurchase,
    notesBn: expense.notesBn,
    createdById: expense.createdById,
    createdByBn: expense.createdByBn,
    voided: expense.voided,
    voidedAt: expense.voidedAt,
    voidedById: expense.voidedById,
    voidedByBn: expense.voidedByBn,
    voidReasonBn: expense.voidReasonBn,
    version: expense.version,
    clientMutationId: expense.clientMutationId,
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
  };
}
