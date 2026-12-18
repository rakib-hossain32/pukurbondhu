import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  adminFarmsService,
  type AdminFarmsService,
} from "../services/farms.service.js";
import type {
  CreateSupportGrantInput,
  ListAdminFarmsQuery,
} from "../validations/farms.validation.js";

export class AdminFarmsController {
  constructor(
    private readonly service: AdminFarmsService = adminFarmsService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = req.validatedQuery as ListAdminFarmsQuery;
      const result = await this.service.listFarms(query);
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  grantSupportAccess = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const grant = await this.service.grantSupportAccess(
        getUuidParam(req, "farmId"),
        req.body as CreateSupportGrantInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(201).json({ grant, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  supportInspect = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const farm = await this.service.getSupportInspectFarm(
        getUuidParam(req, "farmId")
      );
      res.status(200).json({
        redactionPolicy: "FINANCE_AND_OWNER_PII_REDACTED",
        farm,
        requestId: req.requestId,
      });
    } catch (err) {
      next(err);
    }
  };
}

export const adminFarmsController = new AdminFarmsController();
