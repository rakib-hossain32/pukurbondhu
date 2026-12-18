import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { expensesController } from "./controllers/expenses.controller.js";
import {
  CreateExpenseSchema,
  VoidExpenseSchema,
} from "./validations/expenses.validation.js";

export function createExpensesRouter(): Router {
  const router = Router();

  router.get(
    "/farms/:farmId/expenses",
    requireMobileAuth,
    requireFarmAction("finance_read"),
    expensesController.listByFarm
  );

  router.post(
    "/cycles/:cycleId/expenses",
    requireMobileAuth,
    requireFarmAction("finance_write"),
    validateBody(CreateExpenseSchema),
    expensesController.createCycleExpense
  );

  router.post(
    "/expenses/:expenseId/void",
    requireMobileAuth,
    requireFarmAction("finance_void"),
    validateBody(VoidExpenseSchema),
    expensesController.voidExpense
  );

  return router;
}
