import crypto from "node:crypto";
import { prismaRequestMetricsRepository, } from "../../database/repositories/request-metrics.repository.js";
import { logger as defaultLogger } from "../logging/logger.js";
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
const UUID_PATH_PATTERN = /[0-9a-f]{8}-[0-9a-f-]{27}/gi;
export function resolveRequestId(incomingId, generate = () => crypto.randomUUID()) {
    const trimmed = incomingId?.trim();
    return trimmed && REQUEST_ID_PATTERN.test(trimmed) ? trimmed : generate();
}
export function normalizeMetricPath(pathUrl) {
    return pathUrl.replace(UUID_PATH_PATTERN, ":id");
}
export function createRequestContextMiddleware(options = {}) {
    const metricsWriter = options.metricsWriter ?? prismaRequestMetricsRepository;
    const log = options.log ?? defaultLogger;
    const generateRequestId = options.generateRequestId ?? (() => crypto.randomUUID());
    return function requestContextMiddleware(req, res, next) {
        const requestId = resolveRequestId(req.header("x-request-id"), generateRequestId);
        const startNs = process.hrtime.bigint();
        req.requestId = requestId;
        res.setHeader("x-request-id", requestId);
        res.on("finish", () => {
            const durationMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - startNs) / 1_000_000));
            const pathUrl = req.originalUrl.split("?")[0] ?? req.path;
            const isApiRoute = pathUrl.startsWith("/api/v1");
            const isAdminRoute = pathUrl.startsWith("/api/v1/admin");
            const routeGroup = isAdminRoute
                ? "admin"
                : isApiRoute
                    ? "mobile"
                    : "system";
            log.info("http_request", {
                requestId,
                routeGroup,
                method: req.method,
                path: pathUrl,
                statusCode: res.statusCode,
                durationMs,
            });
            if (isApiRoute) {
                void metricsWriter
                    .record({
                    routeGroup,
                    method: req.method,
                    pathPattern: normalizeMetricPath(pathUrl),
                    statusCode: res.statusCode,
                    durationMs,
                    source: isAdminRoute ? "ADMIN" : "MOBILE",
                })
                    .catch((error) => {
                    log.warn("request_metric_persist_failed", {
                        requestId,
                        error: error instanceof Error ? error.message : "Unknown telemetry error",
                    });
                });
            }
        });
        next();
    };
}
export const requestContextMiddleware = createRequestContextMiddleware();
//# sourceMappingURL=request-context.js.map