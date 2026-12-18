import type { NextFunction, Request, Response } from "express";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  subscriptionsService,
  type SubscriptionsService,
} from "../services/subscriptions.service.js";

export class SubscriptionsController {
  constructor(
    private readonly service: SubscriptionsService = subscriptionsService
  ) {}

  getByFarm = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const subscription = await this.service.getFarmSubscription(
        getUuidParam(req, "farmId")
      );
      res.status(200).json({ subscription, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const subscriptionsController = new SubscriptionsController();
