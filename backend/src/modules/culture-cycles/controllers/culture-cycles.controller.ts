import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  cultureCyclesService,
  type CultureCyclesService,
} from "../services/culture-cycles.service.js";
import type { CreateCycleInput } from "../validations/culture-cycles.validation.js";

export class CultureCyclesController {
  constructor(
    private readonly service: CultureCyclesService = cultureCyclesService
  ) {}

  listByPond = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const cycles = await this.service.listCycles(getUuidParam(req, "pondId"));
      res.status(200).json({ cycles, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  create = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.farmContext) {
        throw new UnauthorizedError();
      }
      const cycle = await this.service.createCycle(
        req.farmContext.farmId,
        getUuidParam(req, "pondId"),
        req.body as CreateCycleInput
      );
      res.status(201).json({ cycle, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  close = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const cycle = await this.service.closeCycle(getUuidParam(req, "cycleId"));
      res.status(200).json({ cycle, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const cultureCyclesController = new CultureCyclesController();
