import type {
  Prisma,
  SupportChannel,
  SupportPriority,
  SupportSenderType,
  SupportTicketStatus,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListSupportTicketsQuery } from "../validations/support.validation.js";

export class AdminSupportRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findActiveAccessGrant(adminId: string, farmId: string, now = new Date()) {
    return getPrisma().supportAccessGrant.findFirst({
      where: {
        adminId,
        farmId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
    });
  }

  async searchTickets(query: ListSupportTicketsQuery) {
    const prisma = getPrisma();
    const where: Prisma.SupportTicketWhereInput = query.status
      ? { status: query.status as SupportTicketStatus }
      : {};

    const [total, tickets] = await Promise.all([
      prisma.supportTicket.count({ where }),
      prisma.supportTicket.findMany({
        where,
        include: {
          user: { select: { id: true, phone: true, displayNameBn: true } },
          farm: { select: { id: true, nameBn: true, districtBn: true } },
          assignedAdmin: { select: { id: true, displayName: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return { total, tickets };
  }

  findTicketForDetail(ticketId: string) {
    return getPrisma().supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        user: { select: { id: true, phone: true, displayNameBn: true } },
        farm: { select: { id: true, nameBn: true, districtBn: true } },
        assignedAdmin: { select: { id: true, displayName: true } },
        messages: { orderBy: { createdAt: "asc" } },
      },
    });
  }

  findTicketById(ticketId: string) {
    return getPrisma().supportTicket.findUnique({ where: { id: ticketId } });
  }

  createTicketWithInitialMessage(params: {
    ticketNumber: string;
    userId?: string;
    farmId?: string;
    subject: string;
    category: string;
    channel: SupportChannel;
    priority: SupportPriority;
    slaDueAt: Date;
    senderType: SupportSenderType;
    senderUserId?: string;
    senderAdminId: string | null;
    initialMessage: string;
  }) {
    return this.withTransaction(async (tx) => {
      const created = await tx.supportTicket.create({
        data: {
          ticketNumber: params.ticketNumber,
          userId: params.userId,
          farmId: params.farmId,
          subject: params.subject,
          category: params.category,
          channel: params.channel,
          priority: params.priority,
          status: "OPEN",
          slaDueAt: params.slaDueAt,
        },
      });

      await tx.supportTicketMessage.create({
        data: {
          ticketId: created.id,
          senderType: params.senderType,
          senderUserId: params.senderUserId,
          senderAdminId: params.senderAdminId,
          body: params.initialMessage,
        },
      });

      return created;
    });
  }

  updateTicket(
    ticketId: string,
    data: Prisma.SupportTicketUncheckedUpdateInput
  ) {
    return getPrisma().supportTicket.update({ where: { id: ticketId }, data });
  }

  async replyToTicketTx(
    tx: Prisma.TransactionClient,
    params: {
      ticketId: string;
      adminId: string;
      body: string;
      isInternalNote: boolean;
      markFirstReply: boolean;
    }
  ) {
    const msg = await tx.supportTicketMessage.create({
      data: {
        ticketId: params.ticketId,
        senderType: "ADMIN",
        senderAdminId: params.adminId,
        body: params.body,
        isInternalNote: params.isInternalNote,
      },
    });

    if (params.markFirstReply) {
      await tx.supportTicket.update({
        where: { id: params.ticketId },
        data: { firstRepliedAt: new Date(), status: "IN_PROGRESS" },
      });
    }

    return msg;
  }
}

export const adminSupportRepository = new AdminSupportRepository();
