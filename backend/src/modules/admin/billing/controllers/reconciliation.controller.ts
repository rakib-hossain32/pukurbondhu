import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  billingReconciliationService,
  type BillingReconciliationService,
} from "../services/reconciliation.service.js";
import type {
  ImportProviderEventInput,
  ListProviderEventsQuery,
  ResolveProviderEventInput,
} from "../validations/reconciliation.validation.js";

export class BillingReconciliationController {
  constructor(
    private readonly service: BillingReconciliationService = billingReconciliationService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.listEvents(
        req.validatedQuery as ListProviderEventsQuery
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
      const event = await this.service.getEventDetail(
        getUuidParam(req, "eventId")
      );
      res.status(200).json({ event, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  importEvent = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const result = await this.service.importEvent(
        req.body as ImportProviderEventInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res
        .status(result.replayed ? 200 : 201)
        .json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  resolve = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const event = await this.service.resolveEvent(
        getUuidParam(req, "eventId"),
        req.body as ResolveProviderEventInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(200).json({ event, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const billingReconciliationController =
  new BillingReconciliationController();
