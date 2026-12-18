import {
  FarmRole,
  type Prisma,
  SyncOpStatus,
  SyncOpType,
} from "../../../../generated/prisma/client.js";
import { ConflictError, ValidationError } from "../../../common/errors/app-error.js";
import {
  assertFarmActionAllowed,
  assertPondInScope,
  resolveFarmMembership,
} from "../../../common/guards/farm-scope.guard.js";
import type {
  AuthenticatedMobileUser,
  FarmAuthContext,
} from "../../../types/express.js";
import { toCultureCycleDto } from "../../culture-cycles/mappers/culture-cycles.mapper.js";
import { toExpenseDto } from "../../expenses/mappers/expenses.mapper.js";
import {
  expensesService,
  type ExpensesService,
} from "../../expenses/services/expenses.service.js";
import { feedService, type FeedService } from "../../feed/services/feed.service.js";
import { toPondDto } from "../../ponds/mappers/ponds.mapper.js";
import { pondsService, type PondsService } from "../../ponds/services/ponds.service.js";
import { toSaleDto } from "../../sales/mappers/sales.mapper.js";
import {
  waterQualityService,
  type WaterQualityService,
} from "../../water-quality/services/water-quality.service.js";
import type { SyncPullResponseDto, SyncPushResultItemDto } from "../dto/sync.dto.js";
import { toExistingSyncOpDto } from "../mappers/sync.mapper.js";
import {
  syncRepository,
  type SyncRepository,
} from "../repositories/sync.repository.js";
import {
  SyncExpenseCreatePayloadSchema,
  SyncExpenseVoidPayloadSchema,
  SyncFeedLogPayloadSchema,
  SyncPondUpdatePayloadSchema,
  SyncWaterLogPayloadSchema,
  type SyncPullQueryInput,
  type SyncPushInput,
  type SyncPushOperationInput,
} from "../validations/sync.validation.js";

export class SyncService {
  constructor(
    private readonly repo: SyncRepository = syncRepository,
    private readonly ponds: PondsService = pondsService,
    private readonly feed: FeedService = feedService,
    private readonly expenses: ExpensesService = expensesService,
    private readonly waterQuality: WaterQualityService = waterQualityService
  ) {}

  private authorizeSyncOperation(
    membership: FarmAuthContext,
    op: SyncPushOperationInput
  ): void {
    if (op.entityType === "EXPENSE") {
      assertFarmActionAllowed(
        membership.role,
        op.operation === "VOID" ? "finance_void" : "finance_write"
      );
      return;
    }

    if (op.entityType === "POND") {
      assertFarmActionAllowed(membership.role, "pond_write");
      return;
    }

    if (op.entityType === "FEED_LOG") {
      assertFarmActionAllowed(membership.role, "feed_log");
      if (membership.role === FarmRole.WORKER) {
        assertPondInScope(
          membership.assignedPondIds,
          String(op.payload.pondId ?? "")
        );
      }
      return;
    }

    if (op.entityType === "WATER_LOG") {
      assertFarmActionAllowed(membership.role, "water_log");
      if (membership.role === FarmRole.WORKER && typeof op.payload.pondId === "string") {
        assertPondInScope(membership.assignedPondIds, op.payload.pondId);
      }
    }
  }

  private async executeSingleOperationInTx(
    tx: Prisma.TransactionClient,
    params: {
      op: SyncPushOperationInput;
      membership: FarmAuthContext;
      actor: AuthenticatedMobileUser;
      deviceId: string;
      requestId: string;
    }
  ): Promise<SyncPushResultItemDto> {
    const { op, membership, actor, deviceId, requestId } = params;
    let appliedEntityId: string | undefined;

    if (op.entityType === "POND" && op.operation === "UPDATE" && op.entityId) {
      const payload = SyncPondUpdatePayloadSchema.parse(op.payload);
      const updated = await this.ponds.updatePondInTx(tx, {
        pondId: op.entityId,
        expectedFarmId: op.farmId,
        body: {
          ...payload,
          baseVersion: op.baseVersion ?? payload.baseVersion,
        },
      });
      appliedEntityId = updated.id;
    } else if (op.entityType === "FEED_LOG" && op.operation === "CREATE") {
      const payload = SyncFeedLogPayloadSchema.parse(op.payload);
      const created = await this.feed.recordFeedLogInTx(tx, {
        cycleId: payload.cycleId,
        expectedFarmId: op.farmId,
        farmContext: membership,
        actor,
        body: {
          clientMutationId: op.clientMutationId,
          pondId: payload.pondId,
          feedProductId: payload.feedProductId,
          occurredAt: payload.occurredAt,
          quantity: payload.quantityKg,
          unit: "kg",
          session: payload.session,
          note: payload.note ?? null,
          overrideReasonBn: payload.overrideReasonBn,
          source: "offline_sync",
        },
        requestId,
      });
      appliedEntityId = created.id;
    } else if (op.entityType === "WATER_LOG" && op.operation === "CREATE") {
      const payload = SyncWaterLogPayloadSchema.parse(op.payload);
      const { cycleId, pondId: _p, ...waterBody } = payload;
      const created = await this.waterQuality.createWaterLogInTx(tx, {
        cycleId,
        expectedFarmId: op.farmId,
        farmContext: membership,
        actor,
        body: waterBody,
      });
      appliedEntityId = created.id;
    } else if (op.entityType === "EXPENSE" && op.operation === "CREATE") {
      const payload = SyncExpenseCreatePayloadSchema.parse(op.payload);
      const { cycleId = null, pondId = null, ...expenseBody } = payload;
      const created = await this.expenses.createExpenseInTx(tx, {
        cycleId,
        farmId: op.farmId,
        pondId,
        actor,
        body: {
          ...expenseBody,
          clientMutationId: op.clientMutationId,
        },
        requestId,
      });
      appliedEntityId = created.id;
    } else if (op.entityType === "EXPENSE" && op.operation === "VOID" && op.entityId) {
      const payload = SyncExpenseVoidPayloadSchema.parse({
        voidReasonBn: op.payload.voidReasonBn ?? "Offline void sync",
      });
      const updated = await this.expenses.voidExpenseInTx(tx, {
        expenseId: op.entityId,
        expectedFarmId: op.farmId,
        baseVersion: op.baseVersion,
        actor,
        voidReasonBn: payload.voidReasonBn,
        requestId,
      });
      appliedEntityId = updated.id;
    } else {
      throw new ValidationError(
        `Unsupported sync entity operation: ${op.entityType}:${op.operation}`
      );
    }

    const appliedOp = await this.repo.recordSyncOperation(tx, {
      farmId: op.farmId,
      userId: actor.id,
      deviceId,
      clientMutationId: op.clientMutationId,
      entityType: op.entityType,
      entityId: appliedEntityId ?? op.clientMutationId,
      operation: op.operation as SyncOpType,
      baseVersion: op.baseVersion,
      status: SyncOpStatus.APPLIED,
      payloadJson: op.payload as Prisma.InputJsonValue,
    });

    return {
      clientMutationId: op.clientMutationId,
      status: "APPLIED",
      serverEntityId: appliedEntityId,
      cursor: appliedOp.cursor.toString(),
    };
  }

  async pushOperations(
    actor: AuthenticatedMobileUser,
    body: SyncPushInput,
    requestId: string
  ): Promise<SyncPushResultItemDto[]> {
    const results: SyncPushResultItemDto[] = [];

    for (const op of body.operations) {
      const existingOp = await this.repo.findOperationByMutationId(
        op.clientMutationId
      );
      if (existingOp) {
        results.push(toExistingSyncOpDto(existingOp));
        continue;
      }

      const resolved = await resolveFarmMembership(actor.id, op.farmId);
      const farmContext: FarmAuthContext = {
        farmId: op.farmId,
        role: resolved.role,
        memberId: resolved.memberId,
        assignedPondIds: resolved.assignedPondIds,
      };
      this.authorizeSyncOperation(farmContext, op);

      try {
        const outcome = await this.repo.withTransaction((tx) =>
          this.executeSingleOperationInTx(tx, {
            op,
            membership: farmContext,
            actor,
            deviceId: body.deviceId,
            requestId,
          })
        );
        results.push(outcome);
      } catch (err) {
        if (err instanceof ConflictError) {
          const conflictOp = await this.repo.recordSyncOperation(undefined, {
            farmId: op.farmId,
            userId: actor.id,
            deviceId: body.deviceId,
            clientMutationId: op.clientMutationId,
            entityType: op.entityType,
            entityId: op.entityId ?? op.clientMutationId,
            operation: op.operation as SyncOpType,
            baseVersion: op.baseVersion,
            status: SyncOpStatus.CONFLICT,
            payloadJson: op.payload as Prisma.InputJsonValue,
            responseJson: (err.details ?? {}) as Prisma.InputJsonValue,
            errorMessage: err.message,
          });
          results.push({
            clientMutationId: op.clientMutationId,
            status: "CONFLICT",
            ...(op.entityId ? { serverEntityId: op.entityId } : {}),
            cursor: conflictOp.cursor.toString(),
            conflictReason: err.message,
          });
        } else {
          results.push({
            clientMutationId: op.clientMutationId,
            status: "FAILED",
            error: err instanceof Error ? err.message : "Sync execution failed",
          });
        }
      }
    }

    return results;
  }

  async pullChanges(
    actorId: string,
    query: SyncPullQueryInput
  ): Promise<SyncPullResponseDto> {
    const cursor = BigInt(query.cursor);
    const membership = await resolveFarmMembership(actorId, query.farmId);
    const isWorker = membership.role === FarmRole.WORKER;

    const [ponds, cycles, feedLogs, operations, expenses, sales] =
      await this.repo.pullChangesForFarm({
        farmId: query.farmId,
        cursor,
        isWorker,
        assignedPondIds: membership.assignedPondIds,
      });

    const nextCursor =
      operations.length > 0
        ? operations[operations.length - 1]!.cursor.toString()
        : cursor.toString();

    return {
      farmId: query.farmId,
      role: membership.role,
      nextCursor,
      changes: {
        ponds: ponds.map(toPondDto),
        cycles: cycles.map(toCultureCycleDto),
        feedLogs,
        expenses: expenses.map(toExpenseDto),
        sales: sales.map(toSaleDto),
      },
    };
  }
}

export const syncService = new SyncService();
