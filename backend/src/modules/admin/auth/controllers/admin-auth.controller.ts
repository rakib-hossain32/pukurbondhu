import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  adminAuthService,
  type AdminAuthService,
} from "../services/admin-auth.service.js";
import type {
  AdminLoginInput,
  ChangePasswordInput,
  MfaVerifyInput,
  StepUpVerifyInput,
} from "../validations/admin-auth.validation.js";

export class AdminAuthController {
  constructor(
    private readonly service: AdminAuthService = adminAuthService
  ) {}

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.login(req.body as AdminLoginInput, {
        requestId: req.requestId,
        ip: req.ip,
        userAgent: req.header("user-agent"),
      });
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  enrollMfa = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.enrollMfa(req.header("authorization"), {
        requestId: req.requestId,
        ip: req.ip,
      });
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  verifyMfa = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.verifyMfa(
        req.header("authorization"),
        req.body as MfaVerifyInput,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  getMe = async (req: Request, res: Response): Promise<void> => {
    const admin = req.adminUser!;
    res.status(200).json({
      admin: {
        id: admin.id,
        email: admin.email,
        displayName: admin.displayName,
        roleCode: admin.roleCode,
        requiresMfa: admin.requiresMfa,
        mfaVerified: admin.mfaVerified,
        mfaVerifiedAt: admin.mfaVerifiedAt,
        stepUpVerifiedAt: admin.stepUpVerifiedAt,
        permissions: Array.from(admin.permissions),
      },
      requestId: req.requestId,
    });
  };

  listSessions = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const sessions = await this.service.listSessions(req.adminUser.id);
      res.status(200).json({ sessions, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  logout = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      await this.service.logout(req.adminUser, {
        requestId: req.requestId,
        ip: req.ip,
      });
      res.status(200).json({ success: true, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  stepUp = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const result = await this.service.verifyStepUp(
        req.adminUser,
        req.body as StepUpVerifyInput,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  changePassword = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      await this.service.changePassword(
        req.adminUser,
        req.body as ChangePasswordInput,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ success: true, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  revokeAllSessions = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      await this.service.revokeAllSessions(req.adminUser, {
        requestId: req.requestId,
        ip: req.ip,
      });
      res.status(200).json({ success: true, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  revokeSession = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      await this.service.revokeSession(
        getUuidParam(req, "sessionId"),
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ success: true, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminAuthController = new AdminAuthController();
