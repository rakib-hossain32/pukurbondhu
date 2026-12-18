import { FarmRole, type Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";

export class FarmMembersRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findActiveByFarm(farmId: string) {
    return getPrisma().farmMember.findMany({
      where: { farmId, status: "ACTIVE" },
      include: { pondScopes: { select: { pondId: true } } },
      orderBy: { createdAt: "asc" },
    });
  }

  findMemberInFarm(tx: Prisma.TransactionClient, farmId: string, memberId: string) {
    return tx.farmMember.findFirst({
      where: { id: memberId, farmId },
    });
  }

  findUserIdByPhone(tx: Prisma.TransactionClient, phone: string) {
    return tx.user.findUnique({
      where: { phone },
      select: { id: true },
    });
  }

  findValidPondsInFarm(
    tx: Prisma.TransactionClient,
    farmId: string,
    pondIds: string[]
  ) {
    return tx.pond.findMany({
      where: { farmId, id: { in: pondIds } },
      select: { id: true },
    });
  }

  createMember(
    tx: Prisma.TransactionClient,
    data: {
      farmId: string;
      userId: string | null;
      nameBn: string;
      phone: string;
      role: FarmRole;
      inviteStatus: "ACCEPTED" | "PENDING";
      invitedByUserId: string;
    }
  ) {
    return tx.farmMember.create({ data });
  }

  replaceMemberPondScopes(
    tx: Prisma.TransactionClient,
    memberId: string,
    pondIds: string[]
  ) {
    return tx.memberPondScope.createMany({
      data: pondIds.map((pondId) => ({ memberId, pondId })),
      skipDuplicates: true,
    });
  }

  async overwritePondScopes(
    tx: Prisma.TransactionClient,
    memberId: string,
    pondIds: string[]
  ) {
    await tx.memberPondScope.deleteMany({ where: { memberId } });
    if (pondIds.length > 0) {
      await tx.memberPondScope.createMany({
        data: pondIds.map((pondId) => ({ memberId, pondId })),
        skipDuplicates: true,
      });
    }
    return tx.memberPondScope.findMany({ where: { memberId } });
  }

  findMemberByIdWithScopes(tx: Prisma.TransactionClient, memberId: string) {
    return tx.farmMember.findUniqueOrThrow({
      where: { id: memberId },
      include: { pondScopes: { select: { pondId: true } } },
    });
  }

  createMemberAuditEvent(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      entityId: string;
      actionBn: string;
      actorUserId: string;
      actorNameBn: string;
      reasonBn: string;
      nextJson: Prisma.InputJsonValue;
      requestId: string;
    }
  ) {
    return tx.auditEvent.create({
      data: {
        farmId: params.farmId,
        entityType: "FARM_MEMBER",
        entityId: params.entityId,
        actionBn: params.actionBn,
        actorUserId: params.actorUserId,
        actorNameBn: params.actorNameBn,
        reasonBn: params.reasonBn,
        nextJson: params.nextJson,
        requestId: params.requestId,
      },
    });
  }
}

export const farmMembersRepository = new FarmMembersRepository();
