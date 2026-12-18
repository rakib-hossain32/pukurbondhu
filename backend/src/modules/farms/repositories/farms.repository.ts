import { FarmRole, type Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import type { CreateFarmInput, UpdateFarmInput } from "../validations/farms.validation.js";

export class FarmsRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findFarmsForUser(userId: string) {
    return getPrisma().farm.findMany({
      where: {
        OR: [
          { ownerUserId: userId },
          {
            members: {
              some: { userId, inviteStatus: "ACCEPTED", status: "ACTIVE" },
            },
          },
        ],
      },
      include: {
        subscription: { select: { plan: true, status: true } },
        _count: { select: { ponds: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  findFarmByIdWithSubscription(farmId: string) {
    return getPrisma().farm.findUnique({
      where: { id: farmId },
      include: {
        subscription: { select: { plan: true, status: true, endAt: true } },
      },
    });
  }

  findFarmByIdTx(tx: Prisma.TransactionClient, farmId: string) {
    return tx.farm.findUnique({ where: { id: farmId } });
  }

  createFarmRecord(
    tx: Prisma.TransactionClient,
    ownerUserId: string,
    body: CreateFarmInput
  ) {
    return tx.farm.create({
      data: {
        ownerUserId,
        nameBn: body.nameBn,
        nameEn: body.nameEn,
        districtBn: body.districtBn,
        upazilaBn: body.upazilaBn,
        addressBn: body.addressBn,
        farmTypeBn: body.farmTypeBn,
      },
    });
  }

  createOwnerMemberRecord(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      userId: string;
      nameBn: string;
      phone: string;
    }
  ) {
    return tx.farmMember.create({
      data: {
        farmId: params.farmId,
        userId: params.userId,
        nameBn: params.nameBn,
        phone: params.phone,
        role: FarmRole.OWNER,
        inviteStatus: "ACCEPTED",
      },
    });
  }

  createTrialSubscriptionRecord(tx: Prisma.TransactionClient, farmId: string) {
    return tx.subscription.create({
      data: {
        farmId,
        plan: "TRIAL",
        status: "TRIALING",
        monthlyPriceBdt: 0,
      },
    });
  }

  async updateFarmAtomicVersion(
    tx: Prisma.TransactionClient,
    farmId: string,
    input: Omit<UpdateFarmInput, "baseVersion">,
    expectedVersion?: number
  ) {
    const res = await tx.farm.updateMany({
      where: {
        id: farmId,
        ...(expectedVersion !== undefined ? { version: expectedVersion } : {}),
      },
      data: {
        ...input,
        version: { increment: 1 },
      },
    });

    if (res.count === 0) {
      return null;
    }

    return tx.farm.findUniqueOrThrow({ where: { id: farmId } });
  }

  createFarmAuditEvent(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      actionBn: string;
      actorUserId: string;
      actorNameBn: string;
      reasonBn: string;
      previousJson?: Prisma.InputJsonValue;
      nextJson: Prisma.InputJsonValue;
      requestId: string;
    }
  ) {
    return tx.auditEvent.create({
      data: {
        farmId: params.farmId,
        entityType: "FARM",
        entityId: params.farmId,
        actionBn: params.actionBn,
        actorUserId: params.actorUserId,
        actorNameBn: params.actorNameBn,
        reasonBn: params.reasonBn,
        ...(params.previousJson !== undefined ? { previousJson: params.previousJson } : {}),
        nextJson: params.nextJson,
        requestId: params.requestId,
      },
    });
  }
}

export const farmsRepository = new FarmsRepository();
