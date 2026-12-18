import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import {
  adminConfigurationService,
  type AdminConfigurationService,
} from "../services/configuration.service.js";
import type {
  UpsertConfigInput,
  UpsertFeatureFlagInput,
} from "../validations/configuration.validation.js";

export class AdminConfigurationController {
  constructor(
    private readonly service: AdminConfigurationService = adminConfigurationService
  ) {}

  listFlags = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const flags = await this.service.listFlags();
      res.status(200).json({ flags, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  upsertFlag = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const flag = await this.service.upsertFlag(
        req.body as UpsertFeatureFlagInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ flag, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  listSettings = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const configurations = await this.service.listSettings();
      res.status(200).json({ configurations, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  upsertSetting = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const configuration = await this.service.upsertSetting(
        req.body as UpsertConfigInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ configuration, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminConfigurationController =
  new AdminConfigurationController();
