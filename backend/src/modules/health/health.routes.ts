import { Router } from "express";
import { healthController } from "./controllers/health.controller.js";

export function createHealthRouter(): Router {
  const router = Router();
  router.get("/health", healthController.legacy);
  router.get("/health/live", healthController.live);
  router.get("/health/ready", healthController.ready);
  return router;
}
