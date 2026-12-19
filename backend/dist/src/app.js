import express from "express";
import { registerGlobalMiddleware, registerTerminalMiddleware } from "./bootstrap/middleware.js";
import { registerAdminRoutes, registerMobileRoutes, registerResourceScopedMobileRoutes, } from "./bootstrap/routes.js";
import { apiGeneralRateLimiter } from "./common/middleware/rate-limiter.js";
import { env } from "./config/env.js";
export function createApp() {
    const app = express();
    if (env.trustProxyHops > 0) {
        app.set("trust proxy", env.trustProxyHops);
    }
    registerGlobalMiddleware(app);
    app.get("/api/v1/health", (req, res) => {
        res.status(200).json({
            status: "ok",
            service: "pukurbondhu-backend",
            timezone: env.appTimezone,
            requestId: req.requestId,
        });
    });
    app.use("/api/v1", apiGeneralRateLimiter);
    registerMobileRoutes(app);
    registerAdminRoutes(app);
    registerResourceScopedMobileRoutes(app);
    registerTerminalMiddleware(app);
    return app;
}
//# sourceMappingURL=app.js.map