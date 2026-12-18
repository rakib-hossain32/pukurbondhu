import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  adminUsersService,
  type AdminUsersService,
} from "../services/users.service.js";
import type {
  DeletionDecisionInput,
  ListAdminUsersQuery,
  UpdateUserStatusInput,
} from "../validations/users.validation.js";

export class AdminUsersController {
  constructor(
    private readonly service: AdminUsersService = adminUsersService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = req.validatedQuery as ListAdminUsersQuery;
      const result = await this.service.listUsers(query);
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  listDeletionRequests = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const deletionRequests = await this.service.listDeletionRequests();
      res.status(200).json({ deletionRequests, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  decideDeletionRequest = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const deletionRequest = await this.service.decideDeletionRequest(
        getUuidParam(req, "requestId"),
        req.body as DeletionDecisionInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ deletionRequest, requestId: req.requestId });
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
      const user = await this.service.updateUserStatus(
        getUuidParam(req, "userId"),
        req.body as UpdateUserStatusInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ user, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminUsersController = new AdminUsersController();
