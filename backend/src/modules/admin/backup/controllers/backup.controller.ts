import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import {
  adminBackupService,
  type AdminBackupService,
} from "../services/backup.service.js";

export class AdminBackupController {
  constructor(
    private readonly service: AdminBackupService = adminBackupService
  ) {}

  status = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.getStatus();
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  history = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const history = await this.service.getHistory();
      res.status(200).json({ history, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  trigger = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const result = await this.service.triggerBackup(req.adminUser, {
        requestId: req.requestId,
        ip: req.ip,
      });
      res.status(result.status === "VERIFIED" ? 201 : 200).json({
        ...result,
        requestId: req.requestId,
      });
    } catch (err) {
      next(err);
    }
  };
}

export const adminBackupController = new AdminBackupController();
