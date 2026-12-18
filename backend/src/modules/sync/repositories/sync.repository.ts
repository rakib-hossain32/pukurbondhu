import type {
  Prisma,
  SyncOpStatus,
  SyncOpType,
} from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";

export class SyncRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findOperationByMutationId(clientMutationId: string) {
    return getPrisma().syncOperation.findUnique({
      where: { clientMutationId },
    });
  }

  recordSyncOperation(
    txOrPrisma: Prisma.TransactionClient | undefined,
    data: {
      farmId: string;
      userId: string;
      deviceId: string;
      clientMutationId: string;
      entityType: string;
      entityId: string;
      operation: SyncOpType;
      baseVersion?: number | null;
      status: SyncOpStatus;
      payloadJson: Prisma.InputJsonValue;
      responseJson?: Prisma.InputJsonValue;
      errorMessage?: string;
    }
  ) {
    const client = txOrPrisma ?? getPrisma();
    return client.syncOperation.create({
      data: {
        farmId: data.farmId,
        userId: data.userId,
        deviceId: data.deviceId,
        clientMutationId: data.clientMutationId,
        entityType: data.entityType,
        entityId: data.entityId,
        operation: data.operation,
        baseVersion: data.baseVersion,
        status: data.status,
        payloadJson: data.payloadJson,
        responseJson: data.responseJson,
        errorMessage: data.errorMessage,
      },
    });
  }

  async pullChangesForFarm(params: {
    farmId: string;
    cursor: bigint;
    isWorker: boolean;
    assignedPondIds: string[] | null;
  }) {
    const prisma = getPrisma();
    const scopedPondFilter =
      params.isWorker && params.assignedPondIds
        ? { id: { in: params.assignedPondIds } }
        : {};
    const scopedChildFilter =
      params.isWorker && params.assignedPondIds
        ? { pondId: { in: params.assignedPondIds } }
        : {};

    return Promise.all([
      prisma.pond.findMany({ where: { farmId: params.farmId, ...scopedPondFilter } }),
      prisma.cultureCycle.findMany({
        where: { farmId: params.farmId, ...scopedChildFilter },
      }),
      prisma.feedLog.findMany({
        where: { farmId: params.farmId, ...scopedChildFilter },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.syncOperation.findMany({
        where: {
          farmId: params.farmId,
          cursor: { gt: params.cursor },
          status: "APPLIED",
        },
        orderBy: { cursor: "asc" },
        take: 100,
      }),
      params.isWorker
        ? Promise.resolve([])
        : prisma.expense.findMany({ where: { farmId: params.farmId }, take: 100 }),
      params.isWorker
        ? Promise.resolve([])
        : prisma.sale.findMany({ where: { farmId: params.farmId }, take: 100 }),
    ]);
  }
}

export const syncRepository = new SyncRepository();
