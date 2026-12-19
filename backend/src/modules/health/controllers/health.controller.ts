import type { NextFunction, Request, Response } from "express";
import { healthService, type HealthService } from "../services/health.service.js";

export class HealthController {
  constructor(private readonly service: HealthService = healthService) {}

  legacy = (req: Request, res: Response): void => {
    res.status(200).json({
      ...this.service.getLegacy(),
      requestId: req.requestId,
    });
  };

  live = (req: Request, res: Response): void => {
    res.status(200).json({
      ...this.service.getLiveness(),
      requestId: req.requestId,
    });
  };

  ready = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getReadiness();
      res.status(result.statusCode).json({
        ...result.body,
        requestId: req.requestId,
      });
    } catch (err) {
      next(err);
    }
  };
}

export const healthController = new HealthController();
