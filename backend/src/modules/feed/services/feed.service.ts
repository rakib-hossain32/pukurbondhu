import type { Prisma } from "../../../../generated/prisma/client.js";
import {
  formatMinorUnits,
  minorUnitsToNumber,
  multiplyDecimalToMinorUnits,
} from "../../../common/domain/money.js";
import {
  ConflictError,
  ForbiddenError,
  InsufficientStockError,
  NotFoundError,
  ValidationError,
} from "../../../common/errors/app-error.js";
import { assertPondInScope } from "../../farms/guards/farm-scope.guard.js";
import { runWithIdempotency } from "../../../database/transactions/idempotency.js";
import type {
  AuthenticatedMobileUser,
  FarmAuthContext,
} from "../../../types/express.js";
import type { FeedLogCreatedDto, FeedProductDto } from "../dto/feed.dto.js";
import { toFeedLogCreatedDto, toFeedProductDto } from "../mappers/feed.mapper.js";
import {
  feedRepository,
  type FeedRepository,
} from "../repositories/feed.repository.js";
import {
  normalizeFeedingSession,
  type FeedLogCreateInput,
} from "../validations/feed.validation.js";

export class FeedService {
  constructor(private readonly repo: FeedRepository = feedRepository) {}

  async listFeedProducts(farmId: string): Promise<FeedProductDto[]> {
    const products = await this.repo.findActiveFeedProductsByFarm(farmId);
    return products.map(toFeedProductDto);
  }

  /**
   * Core atomic feeding transaction shared by POST /cycles/:cycleId/feed-logs and POST /sync/push.
   * Uses conditional SQL stock predicate (`remainingKg >= quantity`) unless explicit override is supplied,
   * avoiding silent Math.max(0, ...) clamping while preventing race conditions.
   */
  async recordFeedLogInTx(
    tx: Prisma.TransactionClient,
    params: {
      cycleId: string;
      expectedFarmId?: string;
      farmContext?: FarmAuthContext;
      actor: AuthenticatedMobileUser;
      body: FeedLogCreateInput;
      requestId: string;
    }
  ): Promise<FeedLogCreatedDto> {
    if (params.farmContext?.role === "WORKER") {
      assertPondInScope(params.farmContext.assignedPondIds, params.body.pondId);
    }

    const cycle = await this.repo.findCycleByIdTx(tx, params.cycleId);
    if (!cycle) {
      throw new NotFoundError("চাষ চক্রটি খুঁজে পাওয়া যায়নি।");
    }

    if (params.expectedFarmId && cycle.farmId !== params.expectedFarmId) {
      throw new ForbiddenError(
        "চাষ চক্রটি নির্ধারিত খামারের অন্তর্ভুক্ত নয়।",
        "CROSS_FARM_FORBIDDEN"
      );
    }

    if (cycle.pondId !== params.body.pondId) {
      throw new ValidationError("পুকুর ও চাষ চক্র মিলছে না।", {
        pondId: "Pond does not belong to cycle",
      });
    }

    const feedProduct = await this.repo.findFeedProductInFarmTx(
      tx,
      params.body.feedProductId,
      cycle.farmId
    );
    if (!feedProduct) {
      throw new ValidationError("খাদ্য পণ্য পাওয়া যায়নি।", {
        feedProductId: "Invalid feed product",
      });
    }

    const remaining = Number(feedProduct.remainingKg);
    const hasOverride = Boolean(params.body.overrideReasonBn?.trim());
    if (remaining < params.body.quantity && !hasOverride) {
      throw new InsufficientStockError(
        `মজুদ পর্যাপ্ত নয় (${remaining} kg বাকি আছে)।`
      );
    }

    const updated = await this.repo.decrementStockAtomicTx(tx, {
      feedProductId: feedProduct.id,
      expectedVersion: feedProduct.version,
      quantityKg: params.body.quantity,
      requireSufficientStock: !hasOverride,
    });
    if (!updated) {
      throw new ConflictError(
        "খাদ্য মজুদের তথ্যে সমসাময়িক পরিবর্তন হয়েছে; অনুগ্রহ করে আবার চেষ্টা করুন।"
      );
    }

    const costSnapshotMinor = multiplyDecimalToMinorUnits(
      params.body.quantity,
      3,
      feedProduct.pricePerKg.toString(),
      2,
      2
    );
    const costSnapshot = formatMinorUnits(costSnapshotMinor);

    const feedLog = await this.repo.createFeedLogTx(tx, {
      farmId: cycle.farmId,
      pondId: params.body.pondId,
      cycleId: params.cycleId,
      feedProductId: feedProduct.id,
      feedNameSnapshotBn: feedProduct.nameBn,
      feedBrandSnapshotBn: feedProduct.brandBn,
      feedCategorySnapshotBn: feedProduct.categoryBn,
      occurredAt: new Date(params.body.occurredAt),
      feedingSession: normalizeFeedingSession(params.body.session),
      quantityKg: params.body.quantity,
      costSnapshot,
      recordedByUserId: params.actor.id,
      recordedByBn: params.actor.displayNameBn,
      overrideReasonBn: params.body.overrideReasonBn ?? null,
      notesBn: params.body.note ?? "",
      clientMutationId: params.body.clientMutationId,
    });

    const movement = await this.repo.createConsumptionMovementTx(tx, {
      farmId: cycle.farmId,
      feedProductId: feedProduct.id,
      quantityKg: params.body.quantity,
      unitCost: Number(feedProduct.pricePerKg),
      feedLogId: feedLog.id,
      actorNameBn: params.actor.displayNameBn,
      occurredAt: new Date(params.body.occurredAt),
      reasonBn: params.body.overrideReasonBn ?? "Daily pond feeding",
    });

    await this.repo.createFeedAuditEventTx(tx, {
      farmId: cycle.farmId,
      feedLogId: feedLog.id,
      actorUserId: params.actor.id,
      actorNameBn: params.actor.displayNameBn,
      feedProductId: feedProduct.id,
      quantityKg: params.body.quantity,
      costSnapshot: minorUnitsToNumber(costSnapshotMinor),
      requestId: params.requestId,
    });

    return toFeedLogCreatedDto({
      feedLog,
      movementId: movement.id,
      clientMutationId: params.body.clientMutationId,
    });
  }

  async recordFeedLog(params: {
    cycleId: string;
    farmContext: FarmAuthContext;
    actor: AuthenticatedMobileUser;
    body: FeedLogCreateInput;
    idempotencyKey?: string;
    requestId: string;
  }): Promise<{ statusCode: number; body: FeedLogCreatedDto }> {
    if (params.farmContext.role === "WORKER") {
      assertPondInScope(params.farmContext.assignedPondIds, params.body.pondId);
    }

    return this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `feed_log:${params.cycleId}`,
        idempotencyKey: params.idempotencyKey,
        payload: params.body,
        execute: async () => {
          const dto = await this.recordFeedLogInTx(tx, {
            cycleId: params.cycleId,
            farmContext: params.farmContext,
            actor: params.actor,
            body: params.body,
            requestId: params.requestId,
          });
          return { statusCode: 201, body: dto };
        },
      })
    );
  }
}

export const feedService = new FeedService();
