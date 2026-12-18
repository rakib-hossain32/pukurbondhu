import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  inventoryService,
  type InventoryService,
} from "../services/inventory.service.js";
import type {
  AdjustInventoryInput,
  CreateFeedProductInput,
  FeedPurchaseInput,
} from "../validations/inventory.validation.js";

export class InventoryController {
  constructor(private readonly service: InventoryService = inventoryService) {}

  createProduct = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const feedProduct = await this.service.createFeedProduct(
        getUuidParam(req, "farmId"),
        req.mobileUser,
        req.body as CreateFeedProductInput
      );
      res.status(201).json({ feedProduct, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  recordPurchase = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const result = await this.service.recordFeedPurchase(
        getUuidParam(req, "farmId"),
        req.mobileUser,
        req.body as FeedPurchaseInput
      );
      res.status(201).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  adjust = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const movement = await this.service.adjustInventory(
        getUuidParam(req, "farmId"),
        req.mobileUser,
        req.body as AdjustInventoryInput
      );
      res.status(201).json({ movement, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const inventoryController = new InventoryController();
