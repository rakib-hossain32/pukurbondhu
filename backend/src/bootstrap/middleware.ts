import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { ForbiddenError } from "../common/errors/app-error.js";
import { errorHandlerMiddleware } from "../common/middleware/error-handler.js";
import { requestContextMiddleware } from "../common/middleware/request-context.js";
import { env } from "../config/env.js";

export function registerGlobalMiddleware(app: Express): void {
  app.disable("x-powered-by");

  // Correlation runs first so parser, CORS and domain errors all share a request ID.
  app.use(requestContextMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || env.corsAllowedOrigins.includes(origin)) {
          cb(null, true);
        } else {
          cb(
            new ForbiddenError(
              "Origin not allowed by CORS policy",
              "CORS_ORIGIN_DENIED"
            )
          );
        }
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));
}

export function registerTerminalMiddleware(app: Express): void {
  app.use((req, res) => {
    res.status(404).json({
      code: "ROUTE_NOT_FOUND",
      message: "Route not found",
      requestId: req.requestId,
    });
  });

  app.use(errorHandlerMiddleware);
}
