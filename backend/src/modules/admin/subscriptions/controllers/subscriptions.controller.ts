import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  adminSubscriptionsService,
  type AdminSubscriptionsService,
} from "../services/subscriptions.service.js";
import type {
  ListSubscriptionsQuery,
  SubscriptionEventsQuery,
  UpdateSubscriptionInput,
} from "../validations/subscriptions.validation.js";

export class AdminSubscriptionsController {
  constructor(
    private readonly service: AdminSubscriptionsService = adminSubscriptionsService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const result = await this.service.listSubscriptions(
        (req.validatedQuery ?? { page: 1, pageSize: 50 }) as unknown as ListSubscriptionsQuery,
        req.adminUser
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  detail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const result = await this.service.getSubscriptionDetail(
        getUuidParam(req, "farmId"),
        req.adminUser
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  events = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const result = await this.service.listSubscriptionEvents(
        getUuidParam(req, "farmId"),
        (req.validatedQuery ?? { page: 1, pageSize: 50 }) as unknown as SubscriptionEventsQuery,
        req.adminUser
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const subscription = await this.service.updateSubscription(
        getUuidParam(req, "farmId"),
        req.body as UpdateSubscriptionInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(200).json({ subscription, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminSubscriptionsController = new AdminSubscriptionsController();
