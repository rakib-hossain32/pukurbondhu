import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  billingPaymentsService,
  type BillingPaymentsService,
} from "../services/payments.service.js";
import type {
  CreatePaymentAttemptInput,
  ListPaymentsQuery,
  RecordPaymentInput,
  UpdatePaymentAttemptInput,
} from "../validations/payments.validation.js";

export class BillingPaymentsController {
  constructor(
    private readonly service: BillingPaymentsService = billingPaymentsService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.listPayments(
        req.validatedQuery as ListPaymentsQuery
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  createAttempt = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const attempt = await this.service.createPaymentAttempt(
        getUuidParam(req, "invoiceId"),
        req.body as CreatePaymentAttemptInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(201).json({ attempt, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  updateAttempt = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const attempt = await this.service.updatePaymentAttempt(
        getUuidParam(req, "attemptId"),
        req.body as UpdatePaymentAttemptInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(200).json({ attempt, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  recordPayment = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const result = await this.service.recordPayment(
        getUuidParam(req, "invoiceId"),
        req.body as RecordPaymentInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(201).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const billingPaymentsController = new BillingPaymentsController();
