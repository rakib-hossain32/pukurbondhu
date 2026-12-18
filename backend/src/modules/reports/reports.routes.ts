import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { reportsController } from "./controllers/reports.controller.js";

export function createReportsRouter(): Router {
  const router = Router();

  router.get(
    "/cycles/:cycleId/summary",
    requireMobileAuth,
    requireFarmAction("reports_ops"),
    reportsController.getCycleSummary
  );

  // Financial P&L report strictly restricted to OWNER and ACCOUNTANT
  router.get(
    "/farms/:farmId/financial-summary",
    requireMobileAuth,
    requireFarmAction("reports_finance"),
    reportsController.getFinancialSummary
  );

  return router;
}
