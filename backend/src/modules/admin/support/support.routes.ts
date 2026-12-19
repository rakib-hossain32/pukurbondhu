import { Router } from "express";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { validateBody, validateQuery } from "../../../common/validation/validate.js";
import { adminSupportController } from "./controllers/support.controller.js";
import {
  CreateTicketSchema,
  ListSupportTicketsQuerySchema,
  ReplyTicketSchema,
  UpdateTicketSchema,
  type ReplyTicketInput,
  type UpdateTicketInput,
} from "./validations/support.validation.js";

export function createAdminSupportRouter(): Router {
  const router = Router();
  router.use(requireAdminAuth);

  router.get(
    "/tickets",
    requireAdminPermission("platform.support.tickets.read"),
    validateQuery(ListSupportTicketsQuerySchema),
    adminSupportController.listTickets
  );
  router.post(
    "/tickets",
    requireAdminPermission("platform.support.tickets.create"),
    validateBody(CreateTicketSchema),
    adminSupportController.createTicket
  );
  router.get(
    "/tickets/:ticketId",
    requireAdminPermission("platform.support.tickets.read"),
    adminSupportController.getTicket
  );
  router.patch(
    "/tickets/:ticketId",
    requireAdminPermission((req) => {
      const body = (req.body ?? {}) as Partial<UpdateTicketInput>;
      const required = new Set<string>();
      if (body.assignedAdminId !== undefined) {
        required.add("platform.support.tickets.assign");
      }
      if (
        body.priority !== undefined ||
        body.status !== undefined ||
        body.csatScore !== undefined
      ) {
        required.add("platform.support.tickets.update");
      }
      if (required.size === 0) {
        required.add("platform.support.tickets.update");
      }
      return Array.from(required);
    }),
    validateBody(UpdateTicketSchema),
    adminSupportController.updateTicket
  );
  router.post(
    "/tickets/:ticketId/messages",
    requireAdminPermission((req) => {
      const body = (req.body ?? {}) as Partial<ReplyTicketInput>;
      return body.isInternalNote === true
        ? "platform.support.tickets.notes"
        : "platform.support.tickets.reply";
    }),
    validateBody(ReplyTicketSchema),
    adminSupportController.replyToTicket
  );

  return router;
}
