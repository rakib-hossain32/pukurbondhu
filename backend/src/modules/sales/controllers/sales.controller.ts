import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { salesService, type SalesService } from "../services/sales.service.js";
import type { CreateSaleInput } from "../validations/sales.validation.js";

export class SalesController {
  constructor(private readonly service: SalesService = salesService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const result = await this.service.createSale(
        getUuidParam(req, "harvestId"),
        req.mobileUser,
        req.body as CreateSaleInput,
        req.requestId
      );
      res.status(201).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const salesController = new SalesController();
