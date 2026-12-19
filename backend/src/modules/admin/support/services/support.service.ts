import type {
  Prisma,
  SupportChannel,
  SupportPriority,
  SupportTicketStatus,
} from "../../../../../generated/prisma/client.js";
import { NotFoundError } from "../../../../common/errors/app-error.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import type {
  AdminSupportTicketDto,
  AdminSupportTicketMessageDto,
} from "../dto/support.dto.js";
import {
  toAdminSupportTicketDto,
  toAdminSupportTicketMessageDto,
} from "../mappers/support.mapper.js";
import {
  adminSupportRepository,
  type AdminSupportRepository,
} from "../repositories/support.repository.js";
import type {
  CreateTicketInput,
  ListSupportTicketsQuery,
  ReplyTicketInput,
  UpdateTicketInput,
} from "../validations/support.validation.js";

export class AdminSupportService {
  constructor(
    private readonly repo: AdminSupportRepository = adminSupportRepository
  ) {}

  async listTickets(query: ListSupportTicketsQuery): Promise<{
    tickets: AdminSupportTicketDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, tickets } = await this.repo.searchTickets(query);
    return {
      tickets: tickets.map(toAdminSupportTicketDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async createTicket(
    body: CreateTicketInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminSupportTicketDto> {
    const ticketNumber = `TCK-${Date.now().toString().slice(-6)}`;

    const ticket = await this.repo.createTicketWithInitialMessage({
      ticketNumber,
      userId: body.userId,
      farmId: body.farmId,
      subject: body.subject,
      category: body.category,
      channel: body.channel as SupportChannel,
      priority: body.priority as SupportPriority,
      slaDueAt: new Date(Date.now() + 4 * 60 * 60 * 1000),
      senderType: body.userId ? "FARMER" : "ADMIN",
      senderUserId: body.userId,
      senderAdminId: body.userId ? null : actor.id,
      initialMessage: body.initialMessage,
    });

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "SUPPORT_TICKET_CREATED",
      targetType: "support_ticket",
      targetId: ticket.id,
      reason: `Created support ticket ${ticketNumber}`,
      requestId: context.requestId,
      ip: context.ip,
    });

    return toAdminSupportTicketDto(ticket);
  }

  async getTicket(ticketId: string): Promise<AdminSupportTicketDto> {
    const ticket = await this.repo.findTicketForDetail(ticketId);
    if (!ticket) {
      throw new NotFoundError("Support ticket not found.");
    }
    return toAdminSupportTicketDto(ticket);
  }

  async updateTicket(
    ticketId: string,
    body: UpdateTicketInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminSupportTicketDto> {
    const existing = await this.repo.findTicketById(ticketId);
    if (!existing) {
      throw new NotFoundError("Support ticket not found.");
    }

    const data: Prisma.SupportTicketUncheckedUpdateInput = {
      ...(body.assignedAdminId !== undefined
        ? { assignedAdminId: body.assignedAdminId }
        : {}),
      ...(body.priority ? { priority: body.priority as SupportPriority } : {}),
      ...(body.status
        ? {
            status: body.status as SupportTicketStatus,
            resolvedAt:
              body.status === "RESOLVED" || body.status === "CLOSED"
                ? new Date()
                : null,
          }
        : {}),
      ...(body.csatScore !== undefined ? { csatScore: body.csatScore } : {}),
    };

    const updated = await this.repo.updateTicket(ticketId, data);

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "SUPPORT_TICKET_UPDATED",
      targetType: "support_ticket",
      targetId: ticketId,
      reason: body.reason,
      requestId: context.requestId,
      ip: context.ip,
      before: {
        status: existing.status,
        assignedAdminId: existing.assignedAdminId,
      },
      after: {
        status: updated.status,
        assignedAdminId: updated.assignedAdminId,
      },
    });

    return toAdminSupportTicketDto(updated);
  }

  async replyToTicket(
    ticketId: string,
    body: ReplyTicketInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminSupportTicketMessageDto> {
    const ticket = await this.repo.findTicketById(ticketId);
    if (!ticket) {
      throw new NotFoundError("Support ticket not found.");
    }

    const markFirstReply = !body.isInternalNote && !ticket.firstRepliedAt;
    const message = await this.repo.withTransaction((tx) =>
      this.repo.replyToTicketTx(tx, {
        ticketId,
        adminId: actor.id,
        body: body.body,
        isInternalNote: body.isInternalNote,
        markFirstReply,
      })
    );

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "SUPPORT_TICKET_REPLIED",
      targetType: "support_ticket",
      targetId: ticketId,
      reason: body.isInternalNote
        ? "Added internal note to support ticket"
        : "Replied to farmer support ticket",
      requestId: context.requestId,
      ip: context.ip,
      after: {
        messageId: message.id,
        isInternalNote: message.isInternalNote,
        firstReplyMarked: markFirstReply,
      },
    });

    return toAdminSupportTicketMessageDto(message);
  }
}

export const adminSupportService = new AdminSupportService();
