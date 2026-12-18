import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { syncService, type SyncService } from "../services/sync.service.js";
import type {
  SyncPullQueryInput,
  SyncPushInput,
} from "../validations/sync.validation.js";

export class SyncController {
  constructor(private readonly service: SyncService = syncService) {}

  push = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const results = await this.service.pushOperations(
        req.mobileUser,
        req.body as SyncPushInput,
        req.requestId
      );
      res.status(200).json({ results, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  pull = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const query = req.validatedQuery as SyncPullQueryInput;
      const result = await this.service.pullChanges(req.mobileUser.id, query);
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const syncController = new SyncController();
