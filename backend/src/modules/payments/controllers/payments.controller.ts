import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  paymentsService,
  type PaymentsService,
} from "../services/payments.service.js";
import type { RecordPaymentInput } from "../validations/payments.validation.js";

export class PaymentsController {
  constructor(private readonly service: PaymentsService = paymentsService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const result = await this.service.recordPayment(
        getUuidParam(req, "saleId"),
        req.mobileUser,
        req.body as RecordPaymentInput,
        req.requestId
      );
      res.status(201).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const paymentsController = new PaymentsController();
