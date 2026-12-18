import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { authService, type AuthService } from "../services/auth.service.js";
import type {
  DeleteAccountInput,
  RefreshInput,
  RequestOtpInput,
  VerifyOtpInput,
} from "../validations/auth.validation.js";

export class AuthController {
  constructor(private readonly service: AuthService = authService) {}

  requestOtp = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.requestOtp(
        req.body as RequestOtpInput,
        req.ip
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  verifyOtp = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.verifyOtp(req.body as VerifyOtpInput);
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  refresh = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.refreshSession(req.body as RefreshInput);
      res.status(200).json({ ...result, requestId: req.requestId });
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
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      await this.service.logout(req.mobileUser.sessionId);
      res.status(200).json({ success: true, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  deleteAccount = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = req.mobileUser?.id;
      if (!userId) {
        throw new UnauthorizedError();
      }
      const result = await this.service.requestAccountDeletion(
        userId,
        req.body as DeleteAccountInput
      );
      res.status(202).json({ requestId: req.requestId, ...result });
    } catch (err) {
      next(err);
    }
  };
}

export const authController = new AuthController();
