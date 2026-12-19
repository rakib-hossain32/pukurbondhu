import type { Prisma } from "../../../../generated/prisma/client.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../../common/errors/app-error.js";
import { runWithIdempotency } from "../../../database/transactions/idempotency.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import type { ExpenseDto } from "../dto/expenses.dto.js";
import { toExpenseDto } from "../mappers/expenses.mapper.js";
import {
  expensesRepository,
  type ExpensesRepository,
} from "../repositories/expenses.repository.js";
import type { CreateExpenseInput } from "../validations/expenses.validation.js";

export class ExpensesService {
  constructor(
    private readonly repo: ExpensesRepository = expensesRepository
  ) {}

  async listByFarm(farmId: string): Promise<ExpenseDto[]> {
    const records = await this.repo.findByFarm(farmId);
    return records.map(toExpenseDto);
  }

  async createExpenseInTx(
    tx: Prisma.TransactionClient,
    params: {
      cycleId: string | null;
      farmId?: string;
      pondId?: string | null;
      actor: AuthenticatedMobileUser;
      body: CreateExpenseInput;
      requestId: string;
    }
  ): Promise<ExpenseDto> {
    let targetFarmId = params.farmId;
    let targetPondId = params.pondId ?? null;

    if (params.cycleId) {
      const cycle = await this.repo.findCycleByIdTx(tx, params.cycleId);
      if (!cycle) {
        throw new NotFoundError("চাষ চক্রটি খুঁজে পাওয়া যায়নি।");
      }
      if (targetFarmId && cycle.farmId !== targetFarmId) {
        throw new ForbiddenError(
          "চাষ চক্রটি নির্ধারিত খামারের অন্তর্ভুক্ত নয়।",
          "CROSS_FARM_FORBIDDEN"
        );
      }
      targetFarmId = cycle.farmId;
      targetPondId = cycle.pondId;
    }

    if (!targetFarmId) {
      throw new NotFoundError("খামারের তথ্য নির্ধারণ করা যায়নি।");
    }

    const expense = await this.repo.createExpenseTx(tx, {
      farmId: targetFarmId,
      pondId: targetPondId,
      cycleId: params.cycleId,
      createdById: params.actor.id,
      createdByBn: params.actor.displayNameBn,
      body: params.body,
    });

    await this.repo.createExpenseAuditEventTx(tx, {
      farmId: targetFarmId,
      expenseId: expense.id,
      actionBn: "খরচ নথিভুক্ত",
      actorUserId: params.actor.id,
      actorNameBn: params.actor.displayNameBn,
      reasonBn: "Expense recorded",
      nextJson: { amount: params.body.amount, categoryBn: params.body.categoryBn },
      requestId: params.requestId,
    });

    return toExpenseDto(expense);
  }

  async createCycleExpense(params: {
    cycleId: string;
    actor: AuthenticatedMobileUser;
    body: CreateExpenseInput;
    idempotencyKey?: string;
    requestId: string;
  }): Promise<{ statusCode: number; body: { expense: ExpenseDto; requestId: string } }> {
    return this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `expense_create:${params.cycleId}`,
        idempotencyKey: params.idempotencyKey,
        payload: params.body,
        execute: async () => {
          const expense = await this.createExpenseInTx(tx, {
            cycleId: params.cycleId,
            actor: params.actor,
            body: params.body,
            requestId: params.requestId,
          });
          return {
            statusCode: 201,
            body: { expense, requestId: params.requestId },
          };
        },
      })
    );
  }

  async voidExpenseInTx(
    tx: Prisma.TransactionClient,
    params: {
      expenseId: string;
      expectedFarmId?: string;
      baseVersion?: number | null;
      actor: AuthenticatedMobileUser;
      voidReasonBn: string;
      requestId: string;
    }
  ): Promise<ExpenseDto> {
    const existing = await this.repo.findByIdTx(tx, params.expenseId);
    if (!existing) {
      throw new NotFoundError("খরচের রেকর্ড খুঁজে পাওয়া যায়নি।");
    }
    if (params.expectedFarmId && existing.farmId !== params.expectedFarmId) {
      throw new ForbiddenError(
        "অন্য খামারের খরচ বাতিল করা যাবে না।",
        "CROSS_FARM_FORBIDDEN"
      );
    }
    if (existing.voided) {
      throw new ConflictError("এই খরচটি ইতিমধ্যেই বাতিল (void) করা হয়েছে।");
    }
    if (
      params.baseVersion !== undefined &&
      params.baseVersion !== null &&
      existing.version !== params.baseVersion
    ) {
      throw new ConflictError("খরচের তথ্যে সংস্করণ বিরোধ রয়েছে।", {
        serverVersion: existing.version,
      });
    }

    const updated = await this.repo.markVoidedAtomicTx(tx, {
      expenseId: existing.id,
      expectedVersion: existing.version,
      voidedById: params.actor.id,
      voidedByBn: params.actor.displayNameBn,
      voidReasonBn: params.voidReasonBn,
    });

    if (!updated) {
      throw new ConflictError("খরচটি ইতিমধ্যে পরিবর্তিত বা বাতিল হয়েছে।");
    }

    await this.repo.createExpenseAuditEventTx(tx, {
      farmId: existing.farmId,
      expenseId: existing.id,
      actionBn: "খরচ বাতিল (Void)",
      actorUserId: params.actor.id,
      actorNameBn: params.actor.displayNameBn,
      reasonBn: params.voidReasonBn,
      previousJson: { voided: false, amount: Number(existing.amount) },
      nextJson: { voided: true, voidReasonBn: params.voidReasonBn },
      requestId: params.requestId,
    });

    return toExpenseDto(updated);
  }

  async voidExpense(params: {
    expenseId: string;
    actor: AuthenticatedMobileUser;
    voidReasonBn: string;
    requestId: string;
  }): Promise<ExpenseDto> {
    return this.repo.withTransaction((tx) =>
      this.voidExpenseInTx(tx, params)
    );
  }
}

export const expensesService = new ExpensesService();
