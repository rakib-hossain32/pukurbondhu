import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getUuidParam } from "../../../../common/validation/params.js";
import {
  adminSupportService,
  type AdminSupportService,
} from "../services/support.service.js";
import type {
  CreateTicketInput,
  ListSupportTicketsQuery,
  ReplyTicketInput,
  UpdateTicketInput,
} from "../validations/support.validation.js";

export class AdminSupportController {
  constructor(
    private readonly service: AdminSupportService = adminSupportService
  ) {}

  listTickets = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const query = req.validatedQuery as ListSupportTicketsQuery;
      const result = await this.service.listTickets(query);
      res.status(200).json({ ...result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  createTicket = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const ticket = await this.service.createTicket(
        req.body as CreateTicketInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(201).json({ ticket, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  getTicket = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const ticket = await this.service.getTicket(
        getUuidParam(req, "ticketId"),
        req.adminUser
      );
      res.status(200).json({ ticket, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  updateTicket = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const ticket = await this.service.updateTicket(
        getUuidParam(req, "ticketId"),
        req.body as UpdateTicketInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(200).json({ ticket, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  replyToTicket = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError();
      }
      const message = await this.service.replyToTicket(
        getUuidParam(req, "ticketId"),
        req.body as ReplyTicketInput,
        req.adminUser,
        { requestId: req.requestId, ip: req.ip }
      );
      res.status(201).json({ message, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const adminSupportController = new AdminSupportController();
