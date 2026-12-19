import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  billingRefundsService,
  type BillingRefundsService,
} from "../services/refunds.service.js";
import type {
  CreateRefundInput,
  ExecuteRefundInput,
  ListRefundsQuery,
  ReviewRefundInput,
} from "../validations/refunds.validation.js";

export class BillingRefundsController {
  constructor(
    private readonly service: BillingRefundsService = billingRefundsService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.listRefunds(
        req.validatedQuery as ListRefundsQuery
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  detail = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const refund = await this.service.getRefundDetail(
        getUuidParam(req, "refundId")
      );
      res.status(200).json({ refund, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  createRefund = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const refund = await this.service.createRefund(
        getUuidParam(req, "invoiceId"),
        req.body as CreateRefundInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(201).json({ refund, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  approve = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const refund = await this.service.approveRefund(
        getUuidParam(req, "refundId"),
        req.body as ReviewRefundInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(200).json({ refund, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  reject = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const refund = await this.service.rejectRefund(
        getUuidParam(req, "refundId"),
        req.body as ReviewRefundInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(200).json({ refund, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  execute = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const refund = await this.service.executeRefund(
        getUuidParam(req, "refundId"),
        req.body as ExecuteRefundInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(200).json({ refund, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const billingRefundsController = new BillingRefundsController();
