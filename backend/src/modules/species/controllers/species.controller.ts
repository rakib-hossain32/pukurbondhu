import type { NextFunction, Request, Response } from "express";
import {
  speciesService,
  type SpeciesService,
} from "../services/species.service.js";

export class SpeciesController {
  constructor(private readonly service: SpeciesService = speciesService) {}

  listPublished = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const species = await this.service.listPublishedSpecies();
      res.status(200).json({ species, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const speciesController = new SpeciesController();
