import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  adminStaffService,
  type AdminStaffService,
} from "../services/staff.service.js";
import type {
  CreateStaffInput,
  UpdateStaffRoleInput,
  UpdateStaffStatusInput,
} from "../validations/staff.validation.js";

export class AdminStaffController {
  constructor(
    private readonly service: AdminStaffService = adminStaffService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const staff = await this.service.listStaff();
      res.status(200).json({ staff, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  listRoles = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const roles = await this.service.listRoles();
      res.status(200).json({ roles, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const adminAccount = await this.service.createStaff(
        req.body as CreateStaffInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(201).json({ adminAccount, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  updateRole = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const adminAccount = await this.service.updateStaffRole(
        getUuidParam(req, "adminId"),
        req.body as UpdateStaffRoleInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ adminAccount, requestId: req.requestId });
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
      const adminAccount = await this.service.updateStaffStatus(
        getUuidParam(req, "adminId"),
        req.body as UpdateStaffStatusInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ adminAccount, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminStaffController = new AdminStaffController();
