import type { NextFunction, Request, Response } from "express";
import {
  UnauthorizedError,
  ValidationError,
} from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import {
  adminContentService,
  type AdminContentMutationContext,
  type AdminContentService,
} from "../services/content.service.js";
import type {
  ContentArchiveInput,
  ContentNoteInput,
  ContentReviewInput,
  CreateAnnouncementInput,
  CreateCampaignInput,
  DispatchCampaignInput,
  ListCampaignDeliveriesQuery,
  ListContentRevisionsQuery,
  UpdateAnnouncementInput,
  UpdateSpeciesInput,
  UpsertSpeciesInput,
} from "../validations/content.validation.js";

const MAX_IDEMPOTENCY_KEY_LENGTH = 128;

export class AdminContentController {
  constructor(
    private readonly service: AdminContentService = adminContentService
  ) {}

  private requireActor(req: Request): AuthenticatedAdminUser {
    if (!req.adminUser) {
      throw new UnauthorizedError();
    }
    return req.adminUser;
  }

  private mutationContext(req: Request): AdminContentMutationContext {
    const idempotencyKey = req.header("idempotency-key")?.trim();
    if (
      idempotencyKey &&
      idempotencyKey.length > MAX_IDEMPOTENCY_KEY_LENGTH
    ) {
      throw new ValidationError("Idempotency-Key is too long.", {
        "idempotency-key": `Must be at most ${MAX_IDEMPOTENCY_KEY_LENGTH} characters`,
      });
    }
    return {
      requestId: req.requestId,
      ip: req.ip,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    };
  }

  listSpecies = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const species = await this.service.listSpecies();
      res.status(200).json({ species, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  upsertSpecies = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const species = await this.service.upsertSpecies(
        req.body as UpsertSpeciesInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(201).json({ species, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  updateSpecies = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const species = await this.service.updateSpecies(
        getUuidParam(req, "speciesId"),
        req.body as UpdateSpeciesInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ species, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  submitSpeciesReview = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const species = await this.service.submitSpeciesReview(
        getUuidParam(req, "speciesId"),
        req.body as ContentNoteInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ species, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  reviewSpecies = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const species = await this.service.reviewSpecies(
        getUuidParam(req, "speciesId"),
        req.body as ContentReviewInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ species, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  publishSpecies = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const species = await this.service.publishSpecies(
        getUuidParam(req, "speciesId"),
        req.body as ContentNoteInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ species, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  archiveSpecies = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const species = await this.service.archiveSpecies(
        getUuidParam(req, "speciesId"),
        req.body as ContentArchiveInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ species, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  listSpeciesRevisions = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const query = (req.validatedQuery ?? { limit: 50 }) as ListContentRevisionsQuery;
      const revisions = await this.service.listSpeciesRevisions(
        getUuidParam(req, "speciesId"),
        query.limit
      );
      res.status(200).json({ revisions, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  listAnnouncements = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const announcements = await this.service.listAnnouncements();
      res.status(200).json({ announcements, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  createAnnouncement = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const announcement = await this.service.createAnnouncement(
        req.body as CreateAnnouncementInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(201).json({ announcement, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  updateAnnouncement = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const announcement = await this.service.updateAnnouncement(
        getUuidParam(req, "announcementId"),
        req.body as UpdateAnnouncementInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ announcement, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  submitAnnouncementReview = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const announcement = await this.service.submitAnnouncementReview(
        getUuidParam(req, "announcementId"),
        req.body as ContentNoteInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ announcement, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  reviewAnnouncement = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const announcement = await this.service.reviewAnnouncement(
        getUuidParam(req, "announcementId"),
        req.body as ContentReviewInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ announcement, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  publishAnnouncement = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const announcement = await this.service.publishAnnouncement(
        getUuidParam(req, "announcementId"),
        req.body as ContentNoteInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ announcement, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  archiveAnnouncement = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const announcement = await this.service.archiveAnnouncement(
        getUuidParam(req, "announcementId"),
        req.body as ContentArchiveInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ announcement, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  listAnnouncementRevisions = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const query = (req.validatedQuery ?? { limit: 50 }) as ListContentRevisionsQuery;
      const revisions = await this.service.listAnnouncementRevisions(
        getUuidParam(req, "announcementId"),
        query.limit
      );
      res.status(200).json({ revisions, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  listCampaigns = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const campaigns = await this.service.listCampaigns();
      res.status(200).json({ campaigns, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  createCampaign = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const campaign = await this.service.createCampaign(
        req.body as CreateCampaignInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(201).json({ campaign, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  previewCampaignAudience = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const preview = await this.service.previewCampaignAudience(
        getUuidParam(req, "campaignId"),
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({ preview, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  getCampaignDetail = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const detail = await this.service.getCampaignDetail(
        getUuidParam(req, "campaignId")
      );
      res.status(200).json({ ...detail, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  dispatchCampaign = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.dispatchCampaign(
        getUuidParam(req, "campaignId"),
        req.body as DispatchCampaignInput,
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({
        campaign: result.campaign,
        replayed: result.replayed,
        requestId: req.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  listCampaignDeliveries = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const query = (req.validatedQuery ?? {
        page: 1,
        pageSize: 25,
      }) as ListCampaignDeliveriesQuery;
      const result = await this.service.listCampaignDeliveries(
        getUuidParam(req, "campaignId"),
        query,
        this.requireActor(req)
      );
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  retryCampaignPush = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.service.retryCampaignPush(
        getUuidParam(req, "campaignId"),
        this.requireActor(req),
        this.mutationContext(req)
      );
      res.status(200).json({
        campaign: result.campaign,
        requeuedCount: result.requeuedCount,
        requestId: req.requestId,
      });
    } catch (err) {
      next(err);
    }
  };
}

export const adminContentController = new AdminContentController();
