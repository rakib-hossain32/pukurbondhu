import type { Prisma } from "../../../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../../common/errors/app-error.js";
import { runWithIdempotency } from "../../../database/transactions/idempotency.js";
import type { FarmAuthContext, AuthenticatedMobileUser } from "../../../types/express.js";
import type { FarmDetailResponseDto, FarmDto } from "../dto/farms.dto.js";
import { toFarmDto } from "../mappers/farms.mapper.js";
import {
  farmsRepository,
  type FarmsRepository,
} from "../repositories/farms.repository.js";
import type { CreateFarmInput, UpdateFarmInput } from "../validations/farms.validation.js";

export class FarmsService {
  constructor(private readonly repo: FarmsRepository = farmsRepository) {}

  async listFarmsForUser(userId: string): Promise<FarmDto[]> {
    const farms = await this.repo.findFarmsForUser(userId);
    return farms.map(toFarmDto);
  }

  async createFarm(
    user: AuthenticatedMobileUser,
    body: CreateFarmInput,
    idempotencyKey: string | undefined,
    requestId: string
  ): Promise<{ statusCode: number; body: { farm: FarmDto; requestId: string } }> {
    return this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `farm_create:${user.id}`,
        idempotencyKey,
        payload: body,
        execute: async () => {
          const farm = await this.repo.createFarmRecord(tx, user.id, body);

          await this.repo.createOwnerMemberRecord(tx, {
            farmId: farm.id,
            userId: user.id,
            nameBn: user.displayNameBn,
            phone: user.phone,
          });

          const subscription = await this.repo.createTrialSubscriptionRecord(
            tx,
            farm.id,
            farm.currency
          );

          await this.repo.createSubscriptionEventRecord(tx, {
            subscriptionId: subscription.id,
            farmId: farm.id,
            plan: subscription.plan,
            status: subscription.status,
            amount: subscription.monthlyPriceBdt,
            currency: subscription.currency,
            reason: "Farm created with trial subscription",
          });

          await this.repo.createFarmAuditEvent(tx, {
            farmId: farm.id,
            actionBn: "নতুন খামার তৈরি",
            actorUserId: user.id,
            actorNameBn: user.displayNameBn,
            reasonBn: "Farm created",
            nextJson: farm as unknown as Prisma.InputJsonValue,
            requestId,
          });

          return {
            statusCode: 201,
            body: { farm: toFarmDto(farm), requestId },
          };
        },
      })
    );
  }

  async getFarmDetails(
    farmId: string,
    farmContext: FarmAuthContext
  ): Promise<FarmDetailResponseDto> {
    const farm = await this.repo.findFarmByIdWithSubscription(farmId);
    if (!farm) {
      throw new NotFoundError("খামারটি খুঁজে পাওয়া যায়নি।");
    }

    return {
      farm: toFarmDto(farm),
      role: farmContext.role,
      assignedPondIds: farmContext.assignedPondIds,
    };
  }

  async updateFarm(
    farmId: string,
    user: AuthenticatedMobileUser,
    input: UpdateFarmInput,
    requestId: string
  ): Promise<FarmDto> {
    return this.repo.withTransaction(async (tx) => {
      const existing = await this.repo.findFarmByIdTx(tx, farmId);
      if (!existing) {
        throw new NotFoundError("খামারটি খুঁজে পাওয়া যায়নি।");
      }

      const { baseVersion, ...fields } = input;
      const nextFarm = await this.repo.updateFarmAtomicVersion(
        tx,
        farmId,
        fields,
        baseVersion
      );

      if (!nextFarm) {
        const latest = await this.repo.findFarmByIdTx(tx, farmId);
        throw new ConflictError("খামারের তথ্যে সংস্করণ বিরোধ রয়েছে।", {
          serverVersion: latest?.version ?? existing.version,
          serverRecord: latest ?? existing,
        });
      }

      await this.repo.createFarmAuditEvent(tx, {
        farmId,
        actionBn: "খামারের তথ্য হালনাগাদ",
        actorUserId: user.id,
        actorNameBn: user.displayNameBn,
        reasonBn: "Farm profile updated",
        previousJson: existing as unknown as Prisma.InputJsonValue,
        nextJson: nextFarm as unknown as Prisma.InputJsonValue,
        requestId,
      });

      return toFarmDto(nextFarm);
    });
  }
}

export const farmsService = new FarmsService();
