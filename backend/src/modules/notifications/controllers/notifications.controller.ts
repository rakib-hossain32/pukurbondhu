import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  notificationsService,
  type NotificationsService,
} from "../services/notifications.service.js";

export class NotificationsController {
  constructor(
    private readonly service: NotificationsService = notificationsService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const notifications = await this.service.listForUser(req.mobileUser.id);
      res.status(200).json({ notifications, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  markRead = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const notification = await this.service.markAsRead(
        getUuidParam(req, "notificationId"),
        req.mobileUser.id
      );
      res.status(200).json({ notification, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const notificationsController = new NotificationsController();
