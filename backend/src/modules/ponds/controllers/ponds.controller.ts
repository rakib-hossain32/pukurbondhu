import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { pondsService, type PondsService } from "../services/ponds.service.js";
import type {
  CreatePondInput,
  ListPondsQuery,
  UpdatePondInput,
} from "../validations/ponds.validation.js";

export class PondsController {
  constructor(private readonly service: PondsService = pondsService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.farmContext) {
        throw new UnauthorizedError();
      }
      const query = (req.validatedQuery ?? {}) as ListPondsQuery;
      const result = await this.service.listPonds(
        getUuidParam(req, "farmId"),
        req.farmContext,
        query
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const pond = await this.service.createPond(
        getUuidParam(req, "farmId"),
        req.mobileUser,
        req.body as CreatePondInput,
        req.requestId
      );
      res.status(201).json({ pond, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const pond = await this.service.updatePond(
        getUuidParam(req, "pondId"),
        req.body as UpdatePondInput
      );
      res.status(200).json({ pond, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const pondsController = new PondsController();
