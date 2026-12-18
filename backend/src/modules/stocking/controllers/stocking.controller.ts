import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  stockingService,
  type StockingService,
} from "../services/stocking.service.js";
import type {
  CreateStockingInput,
  TransferInput,
} from "../validations/stocking.validation.js";

export class StockingController {
  constructor(private readonly service: StockingService = stockingService) {}

  createStocking = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const stocking = await this.service.createStockingEvent(
        getUuidParam(req, "cycleId"),
        req.mobileUser,
        req.body as CreateStockingInput
      );
      res.status(201).json({ stocking, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  transferFish = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const transfer = await this.service.transferFish(
        getUuidParam(req, "farmId"),
        req.mobileUser,
        req.body as TransferInput,
        req.requestId
      );
      res.status(201).json({ transfer, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const stockingController = new StockingController();
