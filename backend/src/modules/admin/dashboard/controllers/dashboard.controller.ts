import type { NextFunction, Request, Response } from "express";
import {
  adminDashboardService,
  type AdminDashboardService,
} from "../services/dashboard.service.js";

export class AdminDashboardController {
  constructor(
    private readonly service: AdminDashboardService = adminDashboardService
  ) {}

  overview = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getOverview(
        (req.validatedQuery ?? {}) as Record<string, unknown>,
        req.adminUser!
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  userAnalytics = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getUserAnalytics(
        (req.validatedQuery ?? {}) as Record<string, unknown>
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  farmAnalytics = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getFarmAnalytics(
        (req.validatedQuery ?? {}) as Record<string, unknown>
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  subscriptionAnalytics = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getSubscriptionAnalytics();
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  systemHealth = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getSystemHealth();
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  recentActivities = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getRecentActivities(
        (req.validatedQuery ?? {}) as Record<string, unknown>,
        req.adminUser!
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminDashboardController = new AdminDashboardController();
