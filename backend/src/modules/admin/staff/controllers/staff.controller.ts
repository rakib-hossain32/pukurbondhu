import type { NextFunction, Request, Response } from "express";
import type { AdminRoleCode } from "../../../../../generated/prisma/client.js";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getParam, getUuidParam } from "../../../../common/validation/params.js";
import {
  adminStaffService,
  type AdminStaffService,
} from "../services/staff.service.js";
import {
  adminStaffRolesService,
  type AdminStaffRolesService,
} from "../services/staff-roles.service.js";
import {
  adminStaffSecurityEventsService,
  type AdminStaffSecurityEventsService,
} from "../services/staff-security-events.service.js";
import type {
  CreateStaffInput,
  ListSecurityEventsQuery,
  UpdateRolePermissionsInput,
  UpdateStaffRoleInput,
  UpdateStaffStatusInput,
} from "../validations/staff.validation.js";

export class AdminStaffController {
  constructor(
    private readonly staffService: AdminStaffService = adminStaffService,
    private readonly rolesService: AdminStaffRolesService = adminStaffRolesService,
    private readonly securityEventsService: AdminStaffSecurityEventsService = adminStaffSecurityEventsService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const staff = await this.staffService.listStaff();
      res.status(200).json({ staff, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  detail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const adminAccount = await this.staffService.getStaffDetail(
        getUuidParam(req, "adminId")
      );
      res.status(200).json({ adminAccount, requestId: req.requestId });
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
      const roles = await this.rolesService.listRoles();
      res.status(200).json({ roles, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  listPermissions = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const permissions = await this.rolesService.listPermissions();
      res.status(200).json({ permissions, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  listSecurityEvents = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const query = req.validatedQuery as ListSecurityEventsQuery;
      const result = await this.securityEventsService.listSecurityEvents(
        query,
        req.adminUser
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const adminAccount = await this.staffService.createStaff(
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
      const adminAccount = await this.staffService.updateStaffRole(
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
      const adminAccount = await this.staffService.updateStaffStatus(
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

  updateRolePermissions = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const role = await this.rolesService.updateRolePermissions(
        getParam(req, "roleCode") as AdminRoleCode,
        req.body as UpdateRolePermissionsInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ role, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminStaffController = new AdminStaffController();
