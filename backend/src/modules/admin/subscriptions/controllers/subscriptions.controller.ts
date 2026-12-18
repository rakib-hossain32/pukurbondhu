import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  adminSubscriptionsService,
  type AdminSubscriptionsService,
} from "../services/subscriptions.service.js";
import type { UpdateSubscriptionInput } from "../validations/subscriptions.validation.js";

export class AdminSubscriptionsController {
  constructor(
    private readonly service: AdminSubscriptionsService = adminSubscriptionsService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const subscriptions = await this.service.listSubscriptions();
      res.status(200).json({ subscriptions, requestId: req.requestId });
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
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ subscription, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminSubscriptionsController = new AdminSubscriptionsController();
