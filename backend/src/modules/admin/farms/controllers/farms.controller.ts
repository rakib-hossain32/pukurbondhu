import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  adminFarmsService,
  type AdminFarmsService,
} from "../services/farms.service.js";
import type {
  CreateSupportGrantInput,
  FarmVerificationInput,
  ListAdminFarmsQuery,
  ListFarmActivityQuery,
  ReviewSupportGrantInput,
  UpdateFarmStatusInput,
} from "../validations/farms.validation.js";

export class AdminFarmsController {
  constructor(
    private readonly service: AdminFarmsService = adminFarmsService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const query = req.validatedQuery as ListAdminFarmsQuery;
      const result = await this.service.listFarms(query, req.adminUser);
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
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const farm = await this.service.getFarmDetail(
        getUuidParam(req, "farmId"),
        req.adminUser
      );
      res.status(200).json({ farm, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  members = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getFarmMembers(
        getUuidParam(req, "farmId")
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  verify = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const verification = await this.service.verifyFarm(
        getUuidParam(req, "farmId"),
        req.body as FarmVerificationInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(201).json({ verification, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  updateStatus = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const farm = await this.service.updateFarmStatus(
        getUuidParam(req, "farmId"),
        req.body as UpdateFarmStatusInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ farm, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  activity = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const query = req.validatedQuery as ListFarmActivityQuery;
      const result = await this.service.listFarmActivity(
        getUuidParam(req, "farmId"),
        query,
        req.adminUser
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  requestSupportAccess = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const grant = await this.service.requestSupportAccess(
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

  approveSupportAccess = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const grant = await this.service.approveSupportAccess(
        getUuidParam(req, "farmId"),
        getUuidParam(req, "grantId"),
        req.body as ReviewSupportGrantInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ grant, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  revokeSupportAccess = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const grant = await this.service.revokeSupportAccess(
        getUuidParam(req, "farmId"),
        getUuidParam(req, "grantId"),
        req.body as ReviewSupportGrantInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ grant, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  listSupportAccessGrants = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const grants = await this.service.listSupportAccessGrants(
        getUuidParam(req, "farmId")
      );
      res.status(200).json({ grants, requestId: req.requestId });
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
