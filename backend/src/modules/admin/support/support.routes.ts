import { Router } from "express";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { validateBody, validateQuery } from "../../../common/validation/validate.js";
import { adminSupportController } from "./controllers/support.controller.js";
import {
  CreateTicketSchema,
  ListSupportTicketsQuerySchema,
  ReplyTicketSchema,
  UpdateTicketSchema,
} from "./validations/support.validation.js";

export function createAdminSupportRouter(): Router {
  const router = Router();
  router.use(requireAdminAuth);
  router.use(requireAdminPermission("admin.support.manage"));

  router.get(
    "/tickets",
    validateQuery(ListSupportTicketsQuerySchema),
    adminSupportController.listTickets
  );
  router.post(
    "/tickets",
    validateBody(CreateTicketSchema),
    adminSupportController.createTicket
  );
  router.get("/tickets/:ticketId", adminSupportController.getTicket);
  router.patch(
    "/tickets/:ticketId",
    validateBody(UpdateTicketSchema),
    adminSupportController.updateTicket
  );
  router.post(
    "/tickets/:ticketId/messages",
    validateBody(ReplyTicketSchema),
    adminSupportController.replyToTicket
  );

  return router;
}
