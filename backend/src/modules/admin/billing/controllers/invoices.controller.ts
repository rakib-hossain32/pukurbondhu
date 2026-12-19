import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  billingInvoicesService,
  type BillingInvoicesService,
} from "../services/invoices.service.js";
import type {
  CreateInvoiceInput,
  ListInvoicesQuery,
  VoidInvoiceInput,
} from "../validations/invoices.validation.js";

export class BillingInvoicesController {
  constructor(
    private readonly service: BillingInvoicesService = billingInvoicesService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.listInvoices(
        req.validatedQuery as ListInvoicesQuery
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
      const invoice = await this.service.getInvoiceDetail(
        getUuidParam(req, "invoiceId")
      );
      res.status(200).json({ invoice, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  createInvoice = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const invoice = await this.service.createInvoice(
        req.body as CreateInvoiceInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(201).json({ invoice, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  voidInvoice = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const invoice = await this.service.voidInvoice(
        getUuidParam(req, "invoiceId"),
        req.body as VoidInvoiceInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(200).json({ invoice, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const billingInvoicesController = new BillingInvoicesController();
