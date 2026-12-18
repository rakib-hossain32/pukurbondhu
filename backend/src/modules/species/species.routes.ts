import { Router } from "express";
import { speciesController } from "./controllers/species.controller.js";

export function createSpeciesRouter(): Router {
  const router = Router();
  router.get("/", speciesController.listPublished);
  return router;
}
