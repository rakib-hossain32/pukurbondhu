import type { NextFunction, Request, Response } from "express";
import {
  adminMonitoringService,
  type AdminMonitoringService,
} from "../services/monitoring.service.js";
import type { MonitoringOverviewQuery } from "../validations/monitoring.validation.js";

export class AdminMonitoringController {
  constructor(
    private readonly service: AdminMonitoringService = adminMonitoringService
  ) {}

  overview = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const query = req.validatedQuery as MonitoringOverviewQuery;
      const result = await this.service.getOverview(query);
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminMonitoringController = new AdminMonitoringController();
