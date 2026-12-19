import express from "express";
import { registerGlobalMiddleware, registerTerminalMiddleware } from "./bootstrap/middleware.js";
import {
  registerAdminRoutes,
  registerMobileRoutes,
  registerResourceScopedMobileRoutes,
} from "./bootstrap/routes.js";
import { apiGeneralRateLimiter } from "./common/middleware/rate-limiter.js";
import { env } from "./config/env.js";
import { createHealthRouter } from "./modules/health/health.routes.js";

export function createApp() {
  const app = express();
  if (env.trustProxyHops > 0) {
    app.set("trust proxy", env.trustProxyHops);
  }

  registerGlobalMiddleware(app);

  // Health probes are registered before the general API rate limiter so
  // orchestrators can always reach liveness and readiness endpoints.
  app.use("/api/v1", createHealthRouter());

  app.use("/api/v1", apiGeneralRateLimiter);

  registerMobileRoutes(app);
  registerAdminRoutes(app);
  registerResourceScopedMobileRoutes(app);
  registerTerminalMiddleware(app);

  return app;
}
