import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { feedService, type FeedService } from "../services/feed.service.js";
import type { FeedLogCreateInput } from "../validations/feed.validation.js";

export class FeedController {
  constructor(private readonly service: FeedService = feedService) {}

  listProducts = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const feedProducts = await this.service.listFeedProducts(
        getUuidParam(req, "farmId")
      );
      res.status(200).json({ feedProducts, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  createFeedLog = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser || !req.farmContext) {
        throw new UnauthorizedError();
      }
      const body = req.body as FeedLogCreateInput;
      const out = await this.service.recordFeedLog({
        cycleId: getUuidParam(req, "cycleId"),
        farmContext: req.farmContext,
        actor: req.mobileUser,
        body,
        idempotencyKey:
          req.header("idempotency-key") ?? body.clientMutationId,
        requestId: req.requestId,
      });
      res.status(out.statusCode).json(out.body);
    } catch (err) {
      next(err);
    }
  };
}

export const feedController = new FeedController();
