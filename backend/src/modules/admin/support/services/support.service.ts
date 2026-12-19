import type {
  Prisma,
  SupportChannel,
  SupportPriority,
  SupportTicket,
  SupportTicketStatus,
} from "../../../../../generated/prisma/client.js";
import {
  ConflictError,
  DomainConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../../../common/errors/app-error.js";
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
import {
  isActiveSupportTicketStatus,
  isSupportTicketStatusTransitionAllowed,
  isTerminalSupportTicketStatus,
  SUPPORT_TICKET_STATUS_TRANSITIONS,
} from "../support-policy.js";
import { generateSupportTicketNumber } from "../support-ticket-number.js";
import type {
  CreateTicketInput,
  ListSupportTicketsQuery,
  ReplyTicketInput,
  UpdateTicketInput,
} from "../validations/support.validation.js";

const MAX_TICKET_NUMBER_ATTEMPTS = 5;

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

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
      tickets: tickets.map((ticket) => toAdminSupportTicketDto(ticket)),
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
    const [farm, user] = await Promise.all([
      body.farmId
        ? this.repo.findFarmForSupportTicket(body.farmId)
        : Promise.resolve(null),
      body.userId
        ? this.repo.findUserForSupportTicket(body.userId)
        : Promise.resolve(null),
    ]);

    if (body.farmId && !farm) {
      throw new NotFoundError("Referenced farm not found.");
    }
    if (body.userId && (!user || user.status === "DELETED")) {
      throw new NotFoundError("Referenced user account not found.");
    }
    if (farm && user) {
      const isOwner = farm.ownerUserId === user.id;
      const isActiveMember =
        !isOwner &&
        (await this.repo.countActiveFarmMembership(farm.id, user.id)) > 0;
      if (!isOwner && !isActiveMember) {
        throw new ForbiddenError(
          "Support ticket user does not belong to the referenced farm.",
          "SUPPORT_TICKET_FARM_MISMATCH"
        );
      }
    }

    const slaDueAt = new Date(Date.now() + 4 * 60 * 60 * 1000);
    let ticket: SupportTicket | null = null;

    for (
      let attempt = 0;
      attempt < MAX_TICKET_NUMBER_ATTEMPTS;
      attempt += 1
    ) {
      const ticketNumber = generateSupportTicketNumber();
      try {
        ticket = await this.repo.withTransaction(async (tx) => {
          const created = await this.repo.createTicketWithInitialMessageTx(tx, {
            ticketNumber,
            userId: body.userId,
            farmId: body.farmId,
            subject: body.subject,
            category: body.category,
            channel: body.channel as SupportChannel,
            priority: body.priority as SupportPriority,
            slaDueAt,
            senderType: body.userId ? "FARMER" : "ADMIN",
            senderUserId: body.userId,
            senderAdminId: body.userId ? null : actor.id,
            initialMessage: body.initialMessage,
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "SUPPORT_TICKET_CREATED",
              targetType: "support_ticket",
              targetId: created.id,
              reason: `Created support ticket ${ticketNumber}`,
              requestId: context.requestId,
              ip: context.ip,
              after: {
                ticketNumber,
                userId: created.userId,
                farmId: created.farmId,
                subject: created.subject,
                priority: created.priority,
                status: created.status,
              },
            },
            tx
          );

          return created;
        });
        break;
      } catch (err) {
        if (
          !isUniqueConstraintViolation(err) ||
          attempt === MAX_TICKET_NUMBER_ATTEMPTS - 1
        ) {
          throw err;
        }
      }
    }

    if (!ticket) {
      throw new ConflictError(
        "Unable to allocate a unique support ticket number."
      );
    }

    return toAdminSupportTicketDto(ticket);
  }

  async getTicket(
    ticketId: string,
    actor: AuthenticatedAdminUser
  ): Promise<AdminSupportTicketDto> {
    const ticket = await this.repo.findTicketForDetail(ticketId);
    if (!ticket) {
      throw new NotFoundError("Support ticket not found.");
    }
    return toAdminSupportTicketDto(ticket, {
      includeInternalNotes: actor.permissions.has(
        "platform.support.tickets.notes"
      ),
    });
  }

  async updateTicket(
    ticketId: string,
    body: UpdateTicketInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminSupportTicketDto> {
    if (body.assignedAdminId) {
      const assignee = await this.repo.findAdminForSupportAssignment(
        body.assignedAdminId
      );
      if (!assignee || assignee.status !== "ACTIVE") {
        throw new NotFoundError(
          "Assigned administrator account not found or inactive."
        );
      }
      const canReadTickets = assignee.role.permissions.some(
        (rolePermission) =>
          rolePermission.permission.code === "platform.support.tickets.read"
      );
      if (!canReadTickets) {
        throw new ForbiddenError(
          "Assigned administrator is not authorized to handle support tickets.",
          "SUPPORT_TICKET_ASSIGNEE_INVALID"
        );
      }
    }

    const updated = await this.repo.withTransaction(async (tx) => {
      const current = await this.repo.findTicketByIdTx(tx, ticketId);
      if (!current) {
        throw new NotFoundError("Support ticket not found.");
      }

      const nextStatus = body.status as SupportTicketStatus | undefined;
      if (
        nextStatus &&
        !isSupportTicketStatusTransitionAllowed(current.status, nextStatus)
      ) {
        throw new DomainConflictError(
          "SUPPORT_TICKET_INVALID_TRANSITION",
          `Cannot transition support ticket from ${current.status} to ${nextStatus}.`,
          {
            from: current.status,
            to: nextStatus,
            allowed: SUPPORT_TICKET_STATUS_TRANSITIONS[current.status],
          }
        );
      }

      const now = new Date();
      const data: Prisma.SupportTicketUncheckedUpdateManyInput = {
        ...(body.assignedAdminId !== undefined
          ? { assignedAdminId: body.assignedAdminId }
          : {}),
        ...(body.priority ? { priority: body.priority as SupportPriority } : {}),
        ...(body.csatScore !== undefined ? { csatScore: body.csatScore } : {}),
      };
      if (nextStatus) {
        data.status = nextStatus;
        data.resolvedAt = isTerminalSupportTicketStatus(nextStatus)
          ? (current.resolvedAt ?? now)
          : null;
      }

      const changed = await this.repo.updateTicketWhereStatusTx(
        tx,
        ticketId,
        current.status,
        data
      );
      if (changed.count !== 1) {
        throw new ConflictError(
          "Support ticket changed concurrently before the update could be applied."
        );
      }

      const next = await this.repo.findTicketByIdTx(tx, ticketId);
      if (!next) {
        throw new NotFoundError("Support ticket not found after update.");
      }

      const revokedGrants =
        nextStatus && isTerminalSupportTicketStatus(nextStatus)
          ? await this.repo.findGrantsToRevokeForTicketTx(tx, ticketId)
          : [];

      if (revokedGrants.length > 0) {
        await this.repo.revokeGrantsForTicketTx(tx, ticketId, {
          revokedByAdminId: actor.id,
          revocationReason: `Support ticket ${next.ticketNumber} moved to ${next.status}.`,
          now,
        });

        for (const grant of revokedGrants) {
          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "SUPPORT_ACCESS_REVOKED",
              targetType: "farm",
              targetId: grant.farmId,
              reason: `Support ticket ${next.ticketNumber} moved to ${next.status}; grant ${grant.id} revoked automatically.`,
              requestId: context.requestId,
              ip: context.ip,
              before: { status: grant.status },
              after: {
                grantId: grant.id,
                ticketId,
                targetAdminId: grant.adminId,
                status: "REVOKED",
              },
            },
            tx
          );
        }
      }

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "SUPPORT_TICKET_UPDATED",
          targetType: "support_ticket",
          targetId: ticketId,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          before: {
            status: current.status,
            assignedAdminId: current.assignedAdminId,
            priority: current.priority,
            csatScore: current.csatScore,
          },
          after: {
            status: next.status,
            assignedAdminId: next.assignedAdminId,
            priority: next.priority,
            csatScore: next.csatScore,
            revokedGrantIds: revokedGrants.map((grant) => grant.id),
          },
        },
        tx
      );

      return next;
    });

    return toAdminSupportTicketDto(updated);
  }

  async replyToTicket(
    ticketId: string,
    body: ReplyTicketInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminSupportTicketMessageDto> {
    const result = await this.repo.withTransaction(async (tx) => {
      const existing = await this.repo.findTicketByIdTx(tx, ticketId);
      if (!existing) {
        throw new NotFoundError("Support ticket not found.");
      }
      if (!isActiveSupportTicketStatus(existing.status)) {
        throw new DomainConflictError(
          "SUPPORT_TICKET_NOT_ACTIVE",
          `Cannot add messages to a ${existing.status} support ticket. Reopen the ticket first.`,
          { status: existing.status }
        );
      }

      const now = new Date();
      const reply = await this.repo.replyToTicketTx(tx, {
        ticketId,
        adminId: actor.id,
        body: body.body,
        isInternalNote: body.isInternalNote,
        now,
      });
      if (!reply) {
        throw new DomainConflictError(
          "SUPPORT_TICKET_NOT_ACTIVE",
          "Support ticket changed state before the message could be recorded."
        );
      }

      await writeAdminAuditLog(
        {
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
            messageId: reply.message.id,
            isInternalNote: reply.message.isInternalNote,
            firstReplyMarked: reply.firstReplyMarked,
            ticketNumber: reply.ticket.ticketNumber,
            ticketStatusAfter: reply.firstReplyMarked
              ? "IN_PROGRESS"
              : reply.ticket.status,
          },
        },
        tx
      );

      return reply;
    });

    return toAdminSupportTicketMessageDto(result.message);
  }
}

export const adminSupportService = new AdminSupportService();
