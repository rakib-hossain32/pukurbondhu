import type { NextFunction, Request, Response } from "express";
import {
  auditLogsService,
  type AuditLogsService,
} from "../services/audit-logs.service.js";
import type { ListAuditLogsQuery } from "../validations/audit-logs.validation.js";

export class AuditLogsController {
  constructor(
    private readonly service: AuditLogsService = auditLogsService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = req.validatedQuery as ListAuditLogsQuery;
      const result = await this.service.searchAuditLogs(query, {
        includeDetails:
          req.adminUser?.permissions.has("platform.audit.details.read") ?? false,
      });
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const auditLogsController = new AuditLogsController();
