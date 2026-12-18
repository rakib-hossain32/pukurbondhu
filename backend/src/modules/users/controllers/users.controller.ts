import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { usersService, type UsersService } from "../services/users.service.js";
import type { UpdateProfileInput } from "../validations/users.validation.js";

export class UsersController {
  constructor(private readonly service: UsersService = usersService) {}

  getMe = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = req.mobileUser?.id;
      if (!userId) {
        throw new UnauthorizedError();
      }
      const user = await this.service.getProfile(userId);
      res.status(200).json({ user, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  updateMe = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = req.mobileUser?.id;
      if (!userId) {
        throw new UnauthorizedError();
      }
      const user = await this.service.updateProfile(
        userId,
        req.body as UpdateProfileInput
      );
      res.status(200).json({ user, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const usersController = new UsersController();
