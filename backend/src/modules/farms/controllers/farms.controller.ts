import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { farmsService, type FarmsService } from "../services/farms.service.js";
import type { CreateFarmInput, UpdateFarmInput } from "../validations/farms.validation.js";

export class FarmsController {
  constructor(private readonly service: FarmsService = farmsService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const farms = await this.service.listFarmsForUser(req.mobileUser.id);
      res.status(200).json({ farms, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const body = req.body as CreateFarmInput;
      const idempotencyKey =
        req.header("idempotency-key") ?? body.clientMutationId;

      const out = await this.service.createFarm(
        req.mobileUser,
        body,
        idempotencyKey,
        req.requestId
      );
      res.status(out.statusCode).json(out.body);
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.farmContext) {
        throw new UnauthorizedError();
      }
      const result = await this.service.getFarmDetails(
        getUuidParam(req, "farmId"),
        req.farmContext
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const farm = await this.service.updateFarm(
        getUuidParam(req, "farmId"),
        req.mobileUser,
        req.body as UpdateFarmInput,
        req.requestId
      );
      res.status(200).json({ farm, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const farmsController = new FarmsController();
