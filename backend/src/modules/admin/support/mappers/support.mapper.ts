import type {
  SupportTicket,
  SupportTicketMessage,
} from "../../../../../generated/prisma/client.js";
import { maskPhoneNumber } from "../../../../common/middleware/redact-sensitive.js";
import type {
  AdminSupportTicketDto,
  AdminSupportTicketMessageDto,
} from "../dto/support.dto.js";

type TicketWithRelations = SupportTicket & {
  user?: { id: string; phone: string; displayNameBn: string } | null;
  farm?: { id: string; nameBn: string; districtBn: string } | null;
  assignedAdmin?: { id: string; displayName: string } | null;
  messages?: SupportTicketMessage[];
};

export function toAdminSupportTicketMessageDto(
  message: SupportTicketMessage
): AdminSupportTicketMessageDto {
  return {
    id: message.id,
    ticketId: message.ticketId,
    senderType: message.senderType,
    senderAdminId: message.senderAdminId,
    senderUserId: message.senderUserId,
    body: message.body,
    isInternalNote: message.isInternalNote,
    createdAt: message.createdAt,
  };
}

export function toAdminSupportTicketDto(
  ticket: TicketWithRelations,
  options: { includeInternalNotes?: boolean } = {}
): AdminSupportTicketDto {
  const includeInternalNotes = options.includeInternalNotes ?? true;
  return {
    id: ticket.id,
    ticketNumber: ticket.ticketNumber,
    userId: ticket.userId,
    farmId: ticket.farmId,
    assignedAdminId: ticket.assignedAdminId,
    subject: ticket.subject,
    category: ticket.category,
    channel: ticket.channel,
    priority: ticket.priority,
    status: ticket.status,
    csatScore: ticket.csatScore,
    firstRepliedAt: ticket.firstRepliedAt,
    resolvedAt: ticket.resolvedAt,
    slaDueAt: ticket.slaDueAt,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    ...(ticket.user !== undefined
      ? {
          user: ticket.user
            ? {
                id: ticket.user.id,
                displayNameBn: ticket.user.displayNameBn,
                maskedPhone: maskPhoneNumber(ticket.user.phone),
              }
            : null,
        }
      : {}),
    ...(ticket.farm !== undefined ? { farm: ticket.farm } : {}),
    ...(ticket.assignedAdmin !== undefined
      ? { assignedAdmin: ticket.assignedAdmin }
      : {}),
    ...(ticket.messages !== undefined
      ? {
          messages: ticket.messages
            .filter(
              (message) => includeInternalNotes || !message.isInternalNote
            )
            .map(toAdminSupportTicketMessageDto),
        }
      : {}),
  };
}
