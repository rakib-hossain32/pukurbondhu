import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  fishHealthService,
  type FishHealthService,
} from "../services/fish-health.service.js";
import type { MortalityLogInput } from "../validations/fish-health.validation.js";

export class FishHealthController {
  constructor(
    private readonly service: FishHealthService = fishHealthService
  ) {}

  createMortalityLog = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const mortalityLog = await this.service.createMortalityLog(
        getUuidParam(req, "cycleId"),
        req.mobileUser,
        req.body as MortalityLogInput
      );
      res.status(201).json({ mortalityLog, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const fishHealthController = new FishHealthController();
