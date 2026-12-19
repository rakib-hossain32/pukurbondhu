import type {
  Prisma,
  SupportChannel,
  SupportPriority,
  SupportSenderType,
  SupportAccessGrantStatus,
  SupportTicketStatus,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import { SUPPORT_GRANT_ACTIVE_TICKET_STATUSES } from "../support-policy.js";
import type { ListSupportTicketsQuery } from "../validations/support.validation.js";

export class AdminSupportRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findActiveAccessGrants(
    adminId: string,
    farmId: string,
    now = new Date(),
    take = 10
  ) {
    return getPrisma().supportAccessGrant.findMany({
      where: {
        adminId,
        farmId,
        status: "APPROVED",
        ticketId: { not: null },
        revokedAt: null,
        expiresAt: { gt: now },
      },
      include: {
        ticket: {
          select: { id: true, farmId: true, status: true },
        },
      },
      orderBy: { approvedAt: "desc" },
      take,
    });
  }

  findAdminForSupportGrant(adminId: string) {
    return getPrisma().adminAccount.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        displayName: true,
        status: true,
        role: {
          select: {
            code: true,
            permissions: {
              select: { permission: { select: { code: true } } },
            },
          },
        },
      },
    });
  }

  findTicketForGrant(ticketId: string) {
    return getPrisma().supportTicket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        farmId: true,
        userId: true,
        assignedAdminId: true,
        status: true,
      },
    });
  }

  createSupportAccessGrant(
    data: {
      adminId: string;
      farmId: string;
      ticketId: string;
      reason: string;
      requestedByAdminId: string;
      status: SupportAccessGrantStatus;
      expiresAt: Date;
    },
    client: Pick<Prisma.TransactionClient, "supportAccessGrant"> = getPrisma()
  ) {
    return client.supportAccessGrant.create({
      data,
      include: {
        ticket: { select: { id: true, farmId: true, status: true } },
      },
    });
  }

  findSupportAccessGrant(
    farmId: string,
    grantId: string,
    client: Pick<Prisma.TransactionClient, "supportAccessGrant"> = getPrisma()
  ) {
    return client.supportAccessGrant.findFirst({
      where: { id: grantId, farmId },
      include: {
        ticket: { select: { id: true, farmId: true, status: true } },
      },
    });
  }

  listSupportAccessGrantsForFarm(farmId: string) {
    return getPrisma().supportAccessGrant.findMany({
      where: { farmId },
      select: {
        id: true,
        adminId: true,
        farmId: true,
        ticketId: true,
        reason: true,
        requestedByAdminId: true,
        approvedByAdminId: true,
        revokedByAdminId: true,
        status: true,
        expiresAt: true,
        approvedAt: true,
        revokedAt: true,
        approvalReason: true,
        revocationReason: true,
        createdAt: true,
        updatedAt: true,
        admin: { select: { id: true, displayName: true } },
        requestedByAdmin: { select: { id: true, displayName: true } },
        approvedByAdmin: { select: { id: true, displayName: true } },
        revokedByAdmin: { select: { id: true, displayName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  }

  approveSupportAccessGrant(
    grantId: string,
    params: {
      approvedByAdminId: string;
      approvalReason: string;
      now: Date;
    },
    client: Pick<Prisma.TransactionClient, "supportAccessGrant"> = getPrisma()
  ) {
    return client.supportAccessGrant.updateMany({
      where: {
        id: grantId,
        status: "PENDING",
        revokedAt: null,
        expiresAt: { gt: params.now },
      },
      data: {
        status: "APPROVED",
        approvedByAdminId: params.approvedByAdminId,
        approvedAt: params.now,
        approvalReason: params.approvalReason,
      },
    });
  }

  revokeSupportAccessGrant(
    grantId: string,
    params: {
      revokedByAdminId: string;
      revocationReason: string;
      now: Date;
    },
    client: Pick<Prisma.TransactionClient, "supportAccessGrant"> = getPrisma()
  ) {
    return client.supportAccessGrant.updateMany({
      where: {
        id: grantId,
        status: { in: ["PENDING", "APPROVED"] },
        revokedAt: null,
      },
      data: {
        status: "REVOKED",
        revokedByAdminId: params.revokedByAdminId,
        revokedAt: params.now,
        revocationReason: params.revocationReason,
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
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
        messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      },
    });
  }

  findTicketById(ticketId: string) {
    return getPrisma().supportTicket.findUnique({ where: { id: ticketId } });
  }

  findTicketByIdTx(tx: Prisma.TransactionClient, ticketId: string) {
    return tx.supportTicket.findUnique({ where: { id: ticketId } });
  }

  findAdminForSupportAssignment(adminId: string) {
    return getPrisma().adminAccount.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        status: true,
        role: {
          select: {
            permissions: {
              select: { permission: { select: { code: true } } },
            },
          },
        },
      },
    });
  }

  findFarmForSupportTicket(farmId: string) {
    return getPrisma().farm.findUnique({
      where: { id: farmId },
      select: { id: true, ownerUserId: true },
    });
  }

  findUserForSupportTicket(userId: string) {
    return getPrisma().user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
  }

  countActiveFarmMembership(farmId: string, userId: string) {
    return getPrisma().farmMember.count({
      where: {
        farmId,
        userId,
        inviteStatus: "ACCEPTED",
        status: "ACTIVE",
      },
    });
  }

  createTicketWithInitialMessageTx(
    tx: Prisma.TransactionClient,
    params: {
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
    }
  ) {
    return this.createTicketWithInitialMessageInternal(tx, params);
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
    return this.withTransaction((tx) =>
      this.createTicketWithInitialMessageInternal(tx, params)
    );
  }

  private async createTicketWithInitialMessageInternal(
    tx: Prisma.TransactionClient,
    params: {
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
    }
  ) {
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
  }

  updateTicketWhereStatusTx(
    tx: Prisma.TransactionClient,
    ticketId: string,
    expectedStatus: SupportTicketStatus,
    data: Prisma.SupportTicketUncheckedUpdateManyInput
  ) {
    return tx.supportTicket.updateMany({
      where: { id: ticketId, status: expectedStatus },
      data,
    });
  }

  findGrantsToRevokeForTicketTx(
    tx: Prisma.TransactionClient,
    ticketId: string
  ) {
    return tx.supportAccessGrant.findMany({
      where: {
        ticketId,
        status: { in: ["PENDING", "APPROVED"] },
        revokedAt: null,
      },
      select: {
        id: true,
        farmId: true,
        adminId: true,
        status: true,
        expiresAt: true,
      },
    });
  }

  revokeGrantsForTicketTx(
    tx: Prisma.TransactionClient,
    ticketId: string,
    params: {
      revokedByAdminId: string;
      revocationReason: string;
      now: Date;
    }
  ) {
    return tx.supportAccessGrant.updateMany({
      where: {
        ticketId,
        status: { in: ["PENDING", "APPROVED"] },
        revokedAt: null,
      },
      data: {
        status: "REVOKED",
        revokedByAdminId: params.revokedByAdminId,
        revokedAt: params.now,
        revocationReason: params.revocationReason,
      },
    });
  }

  async replyToTicketTx(
    tx: Prisma.TransactionClient,
    params: {
      ticketId: string;
      adminId: string;
      body: string;
      isInternalNote: boolean;
      now: Date;
    }
  ) {
    const claimed = await tx.supportTicket.updateMany({
      where: {
        id: params.ticketId,
        status: { in: [...SUPPORT_GRANT_ACTIVE_TICKET_STATUSES] },
      },
      data: { updatedAt: params.now },
    });
    if (claimed.count !== 1) {
      return null;
    }

    const ticket = await tx.supportTicket.findUniqueOrThrow({
      where: { id: params.ticketId },
      select: {
        id: true,
        ticketNumber: true,
        farmId: true,
        userId: true,
        status: true,
        firstRepliedAt: true,
      },
    });

    const message = await tx.supportTicketMessage.create({
      data: {
        ticketId: params.ticketId,
        senderType: "ADMIN",
        senderAdminId: params.adminId,
        body: params.body,
        isInternalNote: params.isInternalNote,
      },
    });

    let firstReplyMarked = false;
    if (!params.isInternalNote && !ticket.firstRepliedAt) {
      await tx.supportTicket.update({
        where: { id: params.ticketId },
        data: { firstRepliedAt: params.now, status: "IN_PROGRESS" },
      });
      firstReplyMarked = true;
    }

    return { message, ticket, firstReplyMarked };
  }
}

export const adminSupportRepository = new AdminSupportRepository();
