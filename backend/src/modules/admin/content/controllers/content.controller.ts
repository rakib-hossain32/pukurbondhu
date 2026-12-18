import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  adminContentService,
  type AdminContentService,
} from "../services/content.service.js";
import type {
  CreateAnnouncementInput,
  CreateCampaignInput,
  UpsertSpeciesInput,
} from "../validations/content.validation.js";

export class AdminContentController {
  constructor(
    private readonly service: AdminContentService = adminContentService
  ) {}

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
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const species = await this.service.upsertSpecies(
        req.body as UpsertSpeciesInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(201).json({ species, requestId: req.requestId });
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
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const announcement = await this.service.createAnnouncement(
        req.body as CreateAnnouncementInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(201).json({ announcement, requestId: req.requestId });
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
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const campaign = await this.service.createCampaign(
        req.body as CreateCampaignInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(201).json({ campaign, requestId: req.requestId });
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
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const campaign = await this.service.dispatchCampaign(
        getUuidParam(req, "campaignId"),
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ campaign, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminContentController = new AdminContentController();
