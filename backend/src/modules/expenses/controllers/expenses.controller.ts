import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  expensesService,
  type ExpensesService,
} from "../services/expenses.service.js";
import type {
  CreateExpenseInput,
  VoidExpenseInput,
} from "../validations/expenses.validation.js";

export class ExpensesController {
  constructor(private readonly service: ExpensesService = expensesService) {}

  listByFarm = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const expenses = await this.service.listByFarm(getUuidParam(req, "farmId"));
      res.status(200).json({ expenses, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  createCycleExpense = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const body = req.body as CreateExpenseInput;
      const out = await this.service.createCycleExpense({
        cycleId: getUuidParam(req, "cycleId"),
        actor: req.mobileUser,
        body,
        idempotencyKey:
          req.header("idempotency-key") ?? body.clientMutationId,
        requestId: req.requestId,
      });
      res.status(out.statusCode).json(out.body);
    } catch (err) {
      next(err);
    }
  };

  voidExpense = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const { voidReasonBn } = req.body as VoidExpenseInput;
      const expense = await this.service.voidExpense({
        expenseId: getUuidParam(req, "expenseId"),
        actor: req.mobileUser,
        voidReasonBn,
        requestId: req.requestId,
      });
      res.status(200).json({ expense, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const expensesController = new ExpensesController();
