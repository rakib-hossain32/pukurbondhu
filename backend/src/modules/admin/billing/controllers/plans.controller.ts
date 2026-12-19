import type { NextFunction, Request, Response } from "express";
import type { SubscriptionPlan } from "../../../../../generated/prisma/client.js";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getParam } from "../../../../common/validation/params.js";
import {
  billingPlansService,
  type BillingPlansService,
} from "../services/plans.service.js";
import type {
  AddPlanPriceInput,
  CreatePlanInput,
  ListPlansQuery,
  UpdatePlanInput,
} from "../validations/plans.validation.js";

export class BillingPlansController {
  constructor(
    private readonly service: BillingPlansService = billingPlansService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = req.validatedQuery as ListPlansQuery;
      const result = await this.service.listPlans(query.includeInactive);
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  createPlan = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const plan = await this.service.createPlan(
        req.body as CreatePlanInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(201).json({ plan, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  updatePlan = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const plan = await this.service.updatePlan(
        getParam(req, "code") as SubscriptionPlan,
        req.body as UpdatePlanInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(200).json({ plan, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  addPrice = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const price = await this.service.addPlanPrice(
        getParam(req, "code") as SubscriptionPlan,
        req.body as AddPlanPriceInput,
        req.adminUser,
        {
          requestId: req.requestId,
          ip: req.ip,
          idempotencyKey: req.header("idempotency-key") ?? undefined,
        }
      );
      res.status(201).json({ price, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const billingPlansController = new BillingPlansController();
