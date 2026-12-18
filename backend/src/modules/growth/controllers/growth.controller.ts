import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { growthService, type GrowthService } from "../services/growth.service.js";
import type { GrowthSampleInput } from "../validations/growth.validation.js";

export class GrowthController {
  constructor(private readonly service: GrowthService = growthService) {}

  createSample = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const growthSample = await this.service.createGrowthSample(
        getUuidParam(req, "cycleId"),
        req.mobileUser,
        req.body as GrowthSampleInput
      );
      res.status(201).json({ growthSample, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const growthController = new GrowthController();
