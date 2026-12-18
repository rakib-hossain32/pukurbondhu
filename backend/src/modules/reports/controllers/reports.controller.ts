import type { NextFunction, Request, Response } from "express";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  reportsService,
  type ReportsService,
} from "../services/reports.service.js";

export class ReportsController {
  constructor(private readonly service: ReportsService = reportsService) {}

  getCycleSummary = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getCycleSummary(
        getUuidParam(req, "cycleId")
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  getFinancialSummary = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getFarmFinancialSummary(
        getUuidParam(req, "farmId")
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const reportsController = new ReportsController();
