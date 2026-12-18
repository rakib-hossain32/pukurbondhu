import type { Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import type { CreateCycleInput } from "../validations/culture-cycles.validation.js";

export class CultureCyclesRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findByPondId(pondId: string) {
    return getPrisma().cultureCycle.findMany({
      where: { pondId },
      orderBy: { startDate: "desc" },
    });
  }

  findActiveByPondIdTx(tx: Prisma.TransactionClient, pondId: string) {
    return tx.cultureCycle.findFirst({
      where: { pondId, status: "ACTIVE" },
    });
  }

  findMemberInFarmTx(
    tx: Prisma.TransactionClient,
    farmId: string,
    memberId: string
  ) {
    return tx.farmMember.findFirst({
      where: { id: memberId, farmId, status: "ACTIVE" },
      select: { id: true },
    });
  }

  createCycleTx(
    tx: Prisma.TransactionClient,
    farmId: string,
    pondId: string,
    body: CreateCycleInput
  ) {
    return tx.cultureCycle.create({
      data: {
        farmId,
        pondId,
        nameBn: body.nameBn,
        cultureMethodBn: body.cultureMethodBn,
        speciesIds: body.speciesIds,
        speciesBn: body.speciesBn,
        speciesEn: body.speciesEn,
        responsibleMemberId: body.responsibleMemberId,
        startDate: new Date(body.startDate),
        expectedEndDate: body.expectedEndDate
          ? new Date(body.expectedEndDate)
          : undefined,
        notesBn: body.notesBn,
      },
    });
  }

  closeCycleById(cycleId: string) {
    return getPrisma().cultureCycle.update({
      where: { id: cycleId },
      data: {
        status: "CLOSED",
        actualEndDate: new Date(),
        version: { increment: 1 },
      },
    });
  }
}

export const cultureCyclesRepository = new CultureCyclesRepository();
