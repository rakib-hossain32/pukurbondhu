import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  waterQualityService,
  type WaterQualityService,
} from "../services/water-quality.service.js";
import type { WaterLogInput } from "../validations/water-quality.validation.js";

export class WaterQualityController {
  constructor(
    private readonly service: WaterQualityService = waterQualityService
  ) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const waterQualityLog = await this.service.createWaterLog(
        getUuidParam(req, "cycleId"),
        req.mobileUser,
        req.body as WaterLogInput,
        req.farmContext
      );
      res.status(201).json({ waterQualityLog, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const waterQualityController = new WaterQualityController();
