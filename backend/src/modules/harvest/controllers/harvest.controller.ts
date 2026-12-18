import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  harvestService,
  type HarvestService,
} from "../services/harvest.service.js";
import type { CreateHarvestInput } from "../validations/harvest.validation.js";

export class HarvestController {
  constructor(private readonly service: HarvestService = harvestService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const harvest = await this.service.createHarvest(
        getUuidParam(req, "cycleId"),
        req.mobileUser,
        req.body as CreateHarvestInput,
        req.requestId
      );
      res.status(201).json({ harvest, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const harvestController = new HarvestController();
