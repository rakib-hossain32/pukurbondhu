import { AreaUnit, type Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import type { CreatePondInput, UpdatePondInput } from "../validations/ponds.validation.js";

export class PondsRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findPondsWithActiveCycles(farmId: string, scopedPondIds?: string[]) {
    return getPrisma().pond.findMany({
      where: {
        farmId,
        ...(scopedPondIds !== undefined ? { id: { in: scopedPondIds } } : {}),
      },
      include: {
        cycles: {
          where: { status: "ACTIVE" },
          take: 1,
          orderBy: { startDate: "desc" },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  findPondByIdTx(tx: Prisma.TransactionClient, pondId: string) {
    return tx.pond.findUnique({ where: { id: pondId } });
  }

  createPondTx(
    tx: Prisma.TransactionClient,
    farmId: string,
    body: CreatePondInput,
    areaDecimal: number
  ) {
    return tx.pond.create({
      data: {
        farmId,
        nameBn: body.nameBn,
        nameEn: body.nameEn,
        areaValue: body.areaValue,
        areaUnit: body.areaUnit as AreaUnit,
        areaDecimal,
        waterDepthFt: body.waterDepthFt,
        pondTypeBn: body.pondTypeBn,
        cultureSystemBn: body.cultureSystemBn,
        locationBn: body.locationBn,
      },
    });
  }

  async updatePondAtomicVersionTx(
    tx: Prisma.TransactionClient,
    pondId: string,
    fields: Omit<UpdatePondInput, "baseVersion">,
    areaDecimal: number,
    expectedVersion?: number
  ) {
    const res = await tx.pond.updateMany({
      where: {
        id: pondId,
        ...(expectedVersion !== undefined ? { version: expectedVersion } : {}),
      },
      data: {
        ...fields,
        areaDecimal,
        version: { increment: 1 },
      },
    });
    if (res.count === 0) {
      return null;
    }
    return tx.pond.findUniqueOrThrow({ where: { id: pondId } });
  }

  createPondAuditEventTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      pondId: string;
      actorUserId: string;
      actorNameBn: string;
      nextJson: Prisma.InputJsonValue;
      requestId: string;
    }
  ) {
    return tx.auditEvent.create({
      data: {
        farmId: params.farmId,
        entityType: "POND",
        entityId: params.pondId,
        actionBn: "নতুন পুকুর যোগ",
        actorUserId: params.actorUserId,
        actorNameBn: params.actorNameBn,
        reasonBn: "Pond registered",
        nextJson: params.nextJson,
        requestId: params.requestId,
      },
    });
  }
}

export const pondsRepository = new PondsRepository();
