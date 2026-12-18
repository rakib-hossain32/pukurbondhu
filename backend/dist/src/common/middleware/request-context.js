import crypto from "node:crypto";
import { getPrisma } from "../../database/prisma-client.js";
import { logger } from "../logging/logger.js";
export function requestContextMiddleware(req, res, next) {
    const incomingId = req.header("x-request-id");
    const requestId = incomingId?.trim() || crypto.randomUUID();
    const startNs = process.hrtime.bigint();
    req.requestId = requestId;
    res.setHeader("x-request-id", requestId);
    res.on("finish", () => {
        const durationMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - startNs) / 1_000_000));
        const pathUrl = req.originalUrl.split("?")[0] ?? req.path;
        const isAdminRoute = pathUrl.startsWith("/api/v1/admin");
        const routeGroup = isAdminRoute ? "admin" : pathUrl.startsWith("/api/v1") ? "mobile" : "system";
        logger.info("http_request", {
            requestId,
            method: req.method,
            path: pathUrl,
            statusCode: res.statusCode,
            durationMs,
        });
        // Skip recording synthetic metric writes for health checks / monitoring endpoints recursively if needed
        if (pathUrl.startsWith("/api/v1")) {
            void getPrisma()
                .apiRequestMetricLog.create({
                data: {
                    routeGroup,
                    method: req.method,
                    pathPattern: pathUrl.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id"),
                    statusCode: res.statusCode,
                    durationMs,
                    source: isAdminRoute ? "ADMIN" : "MOBILE",
                },
            })
                .catch(() => {
                // Never crash responses if async telemetry persistence fails after response finishes
            });
        }
    });
    next();
}
//# sourceMappingURL=request-context.js.map