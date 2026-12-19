import {
  CampaignStatus,
  NotificationChannel,
  NotificationDeliveryStatus,
  type NotificationCampaign,
  type Prisma,
} from "../../../../../generated/prisma/client.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import {
  ConflictError,
  NotFoundError,
} from "../../../../common/errors/app-error.js";
import { sha256Hex } from "../../../../common/security/crypto.js";
import { redactSensitiveText } from "../../../../common/security/redact-text.js";
import { runWithIdempotency } from "../../../../database/transactions/idempotency.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import {
  buildAudienceBreakdown,
  buildAudienceHash,
  normalizeCampaignAudience,
} from "../domain/campaign-audience.js";
import {
  DEFAULT_MAX_PUSH_ATTEMPTS,
  resolvePushDeliveryUpdate,
  type PushSendResult,
} from "../domain/push-delivery-policy.js";
import type {
  AdminCampaignAudiencePreviewDto,
  AdminCampaignDeliveryDto,
  AdminCampaignDeliverySummaryDto,
  AdminCampaignDetailDto,
  AdminCampaignDispatchResultDto,
  AdminNotificationCampaignDto,
  AdminPushProcessingSummaryDto,
  AdminPushProviderStatusDto,
} from "../dto/content.dto.js";
import {
  toAdminCampaignDeliveryDto,
  toAdminNotificationCampaignDto,
} from "../mappers/content.mapper.js";
import {
  fcmPushProvider,
  type PushNotificationProvider,
  type PushProviderAvailability,
} from "../providers/push-provider.js";
import {
  adminContentRepository,
  type AdminContentRepository,
} from "../repositories/content.repository.js";
import type {
  CreateCampaignInput,
  DispatchCampaignInput,
  ListCampaignDeliveriesQuery,
} from "../validations/content.validation.js";

export interface CampaignMutationContext {
  requestId: string;
  ip?: string;
  idempotencyKey?: string;
}

function toProviderStatusDto(
  availability: PushProviderAvailability
): AdminPushProviderStatusDto {
  return {
    provider: availability.provider,
    status: availability.status,
    reason: availability.reason,
  };
}

function assertCampaignDispatchable(campaign: NotificationCampaign): void {
  const isPreDispatchStatus =
    campaign.status === CampaignStatus.DRAFT ||
    campaign.status === CampaignStatus.SCHEDULED;
  if (!isPreDispatchStatus || campaign.sentAt !== null) {
    throw new ConflictError(
      "Notification campaign has already been dispatched."
    );
  }
}

function buildRecipientRef(delivery: {
  id: string;
  campaignId: string;
  userId: string | null;
}): string {
  return sha256Hex({
    campaignId: delivery.campaignId,
    deliveryId: delivery.id,
    userId: delivery.userId ?? "DELETED_OR_ANONYMIZED",
  }).slice(0, 32);
}

export class AdminContentCampaignService {
  constructor(
    private readonly repo: AdminContentRepository = adminContentRepository,
    private readonly pushProvider: PushNotificationProvider = fcmPushProvider
  ) {}

  async listCampaigns(): Promise<AdminNotificationCampaignDto[]> {
    const campaigns = await this.repo.findCampaigns(50);
    return campaigns.map(toAdminNotificationCampaignDto);
  }

  async createCampaign(
    body: CreateCampaignInput,
    actor: AuthenticatedAdminUser,
    context: CampaignMutationContext
  ): Promise<AdminNotificationCampaignDto> {
    const criteria = normalizeCampaignAudience(body);
    const availability = this.pushProvider.getAvailability();
    const initialPushStatus =
      availability.status === "AVAILABLE" ? "PENDING" : "NOT_CONFIGURED";

    const campaign = await this.repo.withTransaction(async (tx) => {
      const created = await this.repo.createCampaignTx(tx, {
        titleBn: body.titleBn,
        titleEn: body.titleEn,
        bodyBn: body.bodyBn,
        bodyEn: body.bodyEn,
        targetRole: criteria.targetRole,
        targetDistrict: criteria.targetDistrict,
        targetPlan: criteria.targetPlan,
        status: CampaignStatus.DRAFT,
        pushStatus: initialPushStatus,
        audienceCriteriaJson: criteria as unknown as Prisma.InputJsonValue,
        createdByAdminId: actor.id,
      });

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "CAMPAIGN_CREATED",
          targetType: "notification_campaign",
          targetId: created.id,
          reason: "Notification campaign created",
          requestId: context.requestId,
          ip: context.ip,
          after: {
            targetRole: created.targetRole,
            targetDistrict: created.targetDistrict,
            targetPlan: created.targetPlan,
            pushStatus: created.pushStatus,
          },
        },
        tx
      );

      return created;
    });

    return toAdminNotificationCampaignDto(campaign);
  }

  async previewCampaignAudience(
    campaignId: string,
    actor: AuthenticatedAdminUser,
    context: CampaignMutationContext
  ): Promise<AdminCampaignAudiencePreviewDto> {
    return this.repo.withTransaction(async (tx) => {
      const campaign = await this.repo.findCampaignByIdTx(tx, campaignId);
      if (!campaign) {
        throw new NotFoundError("Notification campaign not found.");
      }
      assertCampaignDispatchable(campaign);

      const criteria = normalizeCampaignAudience({
        targetRole: campaign.targetRole,
        targetDistrict: campaign.targetDistrict,
        targetPlan: campaign.targetPlan,
      });
      const users = await this.repo.findAudienceUsersForCriteriaTx(
        tx,
        criteria
      );
      const generatedAt = new Date();
      const audienceHash = buildAudienceHash(criteria, users);
      const breakdownByRole = buildAudienceBreakdown(users);

      await this.repo.updateCampaignAudiencePreviewTx(tx, campaignId, {
        criteria,
        audienceHash,
        audienceCount: users.length,
        previewedAt: generatedAt,
      });

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "CAMPAIGN_AUDIENCE_PREVIEWED",
          targetType: "notification_campaign",
          targetId: campaignId,
          reason: "Notification campaign audience previewed",
          requestId: context.requestId,
          ip: context.ip,
          after: {
            audienceHash,
            audienceCount: users.length,
            breakdownByRole,
          },
        },
        tx
      );

      return {
        campaignId,
        criteria,
        recipientCount: users.length,
        breakdownByRole,
        audienceHash,
        generatedAt,
        pushProvider: toProviderStatusDto(this.pushProvider.getAvailability()),
      };
    });
  }

  async dispatchCampaign(
    campaignId: string,
    body: DispatchCampaignInput,
    actor: AuthenticatedAdminUser,
    context: CampaignMutationContext
  ): Promise<AdminCampaignDispatchResultDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `admin_content_campaign_dispatch:${campaignId}:${actor.id}`,
        idempotencyKey: context.idempotencyKey,
        payload: {
          expectedAudienceHash: body.expectedAudienceHash ?? null,
        },
        execute: async () => {
          const campaign = await this.repo.findCampaignByIdTx(tx, campaignId);
          if (!campaign) {
            throw new NotFoundError("Notification campaign not found.");
          }
          assertCampaignDispatchable(campaign);

          const criteria = normalizeCampaignAudience({
            targetRole: campaign.targetRole,
            targetDistrict: campaign.targetDistrict,
            targetPlan: campaign.targetPlan,
          });
          const users = await this.repo.findAudienceUsersForCriteriaTx(
            tx,
            criteria
          );
          const audienceHash = buildAudienceHash(criteria, users);

          if (
            campaign.audienceHash &&
            campaign.audienceHash !== audienceHash
          ) {
            throw new ConflictError(
              "Campaign audience changed since the last preview. Preview the audience again before dispatch."
            );
          }
          if (
            body.expectedAudienceHash &&
            body.expectedAudienceHash !== audienceHash
          ) {
            throw new ConflictError(
              "Campaign audience hash does not match the expected hash.",
              {
                expectedAudienceHash: body.expectedAudienceHash,
                actualAudienceHash: audienceHash,
                recipientCount: users.length,
              }
            );
          }

          const availability = this.pushProvider.getAvailability();
          const providerAvailable = availability.status === "AVAILABLE";
          const safeProviderReason =
            redactSensitiveText(availability.reason, 240) ??
            "Push provider status is unavailable.";
          const now = new Date();
          const recipientCount = users.length;

          let status: CampaignStatus;
          let pushStatus: string;
          let pushAttemptedAt: Date | null = null;
          let pushCompletedAt: Date | null = null;
          let pushLastError: string | null = null;

          if (recipientCount === 0) {
            status = CampaignStatus.SENT;
            pushStatus = "NOT_APPLICABLE";
            pushCompletedAt = now;
          } else if (providerAvailable) {
            status = CampaignStatus.PROCESSING;
            pushStatus = "PENDING";
            pushAttemptedAt = now;
          } else {
            status = CampaignStatus.PARTIAL_NOT_CONFIGURED;
            pushStatus = "NOT_CONFIGURED";
            pushCompletedAt = now;
            pushLastError = safeProviderReason;
          }

          await this.repo.claimCampaignDispatchTx(tx, {
            campaignId,
            status,
            sentAt: now,
            recipientCount,
            pushStatus,
            criteria,
            audienceHash,
            pushAttemptedAt,
            pushCompletedAt,
            pushLastError,
          });

          const userIds = users.map((user) => user.id);
          await this.repo.createCampaignNotificationsTx(tx, {
            campaignId,
            titleBn: campaign.titleBn,
            bodyBn: campaign.bodyBn,
            targetRole: campaign.targetRole,
            userIds,
          });

          const notifications = await this.repo.findCampaignNotificationsTx(
            tx,
            campaignId,
            userIds
          );
          const notificationIdByUserId = new Map<string, string>();
          for (const notification of notifications) {
            if (notification.userId) {
              notificationIdByUserId.set(
                notification.userId,
                notification.id
              );
            }
          }

          const deliveryRows: Prisma.NotificationDeliveryCreateManyInput[] = [];
          for (const user of users) {
            const notificationId =
              notificationIdByUserId.get(user.id) ?? null;
            deliveryRows.push({
              campaignId,
              userId: user.id,
              notificationId,
              channel: NotificationChannel.IN_APP,
              status: NotificationDeliveryStatus.DELIVERED,
              attemptCount: 1,
              maxAttempts: 1,
              nextAttemptAt: null,
              lastAttemptAt: now,
              deliveredAt: now,
              provider: "IN_APP",
              providerResponseJson: {
                provider: "IN_APP",
                outcome: "DELIVERED",
              },
              lastError: null,
            });

            if (providerAvailable) {
              deliveryRows.push({
                campaignId,
                userId: user.id,
                notificationId: null,
                channel: NotificationChannel.PUSH,
                status: NotificationDeliveryStatus.PENDING,
                attemptCount: 0,
                maxAttempts: DEFAULT_MAX_PUSH_ATTEMPTS,
                nextAttemptAt: now,
                lastAttemptAt: null,
                deliveredAt: null,
                provider: null,
                providerErrorCode: null,
                lastError: null,
              });
            } else {
              deliveryRows.push({
                campaignId,
                userId: user.id,
                notificationId: null,
                channel: NotificationChannel.PUSH,
                status: NotificationDeliveryStatus.NOT_CONFIGURED,
                attemptCount: 0,
                maxAttempts: DEFAULT_MAX_PUSH_ATTEMPTS,
                nextAttemptAt: null,
                lastAttemptAt: null,
                deliveredAt: null,
                provider: "FCM",
                providerErrorCode: "PUSH_PROVIDER_NOT_CONFIGURED",
                providerResponseJson: {
                  provider: "FCM",
                  outcome: "NOT_CONFIGURED",
                  statusCode: null,
                  errorCode: "PUSH_PROVIDER_NOT_CONFIGURED",
                  message: safeProviderReason,
                },
                lastError: safeProviderReason,
              });
            }
          }

          await this.repo.createNotificationDeliveriesTx(tx, deliveryRows);

          const updated = await this.repo.findCampaignByIdTx(tx, campaignId);
          if (!updated) {
            throw new NotFoundError("Notification campaign not found.");
          }

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "CAMPAIGN_DISPATCHED",
              targetType: "notification_campaign",
              targetId: campaignId,
              reason: providerAvailable
                ? "Dispatched in-app notifications and queued push delivery."
                : "Dispatched in-app notifications; push provider is not configured.",
              requestId: context.requestId,
              ip: context.ip,
              after: {
                status: updated.status,
                pushStatus: updated.pushStatus,
                inAppDeliveredCount: updated.inAppDeliveredCount,
                recipientCount,
                audienceHash,
              },
            },
            tx
          );

          return {
            statusCode: 200,
            body: {
              campaign: toAdminNotificationCampaignDto(updated),
            },
          };
        },
      })
    );

    return {
      campaign: result.body.campaign,
      replayed: result.replayed,
    };
  }

  async getCampaignDetail(
    campaignId: string
  ): Promise<AdminCampaignDetailDto> {
    const campaign = await this.repo.findCampaignById(campaignId);
    if (!campaign) {
      throw new NotFoundError("Notification campaign not found.");
    }

    const rows =
      await this.repo.groupCampaignDeliveriesByChannelStatus(campaignId);
    const deliverySummary: AdminCampaignDeliverySummaryDto = {
      total: 0,
      byChannel: {},
      byStatus: {},
    };
    for (const row of rows) {
      deliverySummary.total += row.count;
      deliverySummary.byChannel[row.channel] =
        (deliverySummary.byChannel[row.channel] ?? 0) + row.count;
      deliverySummary.byStatus[row.status] =
        (deliverySummary.byStatus[row.status] ?? 0) + row.count;
    }

    return {
      campaign: toAdminNotificationCampaignDto(campaign),
      deliverySummary,
      pushProvider: toProviderStatusDto(this.pushProvider.getAvailability()),
    };
  }

  async listCampaignDeliveries(
    campaignId: string,
    query: ListCampaignDeliveriesQuery,
    actor: AuthenticatedAdminUser
  ): Promise<{
    deliveries: AdminCampaignDeliveryDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const campaign = await this.repo.findCampaignById(campaignId);
    if (!campaign) {
      throw new NotFoundError("Notification campaign not found.");
    }

    const { deliveries, total } = await this.repo.findCampaignDeliveries(
      campaignId,
      {
        channel: query.channel as NotificationChannel | undefined,
        status: query.status as NotificationDeliveryStatus | undefined,
        page: query.page,
        pageSize: query.pageSize,
      }
    );
    const includeUserId = actor.permissions.has("platform.users.read");

    return {
      deliveries: deliveries.map((delivery) =>
        toAdminCampaignDeliveryDto(
          delivery,
          buildRecipientRef(delivery),
          includeUserId
        )
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async retryCampaignPush(
    campaignId: string,
    actor: AuthenticatedAdminUser,
    context: CampaignMutationContext
  ): Promise<{
    campaign: AdminNotificationCampaignDto;
    requeuedCount: number;
  }> {
    const availability = this.pushProvider.getAvailability();
    if (availability.status !== "AVAILABLE") {
      throw new ConflictError(
        "Push provider is not available; failed push deliveries cannot be requeued until a verified provider integration is configured."
      );
    }

    return this.repo.withTransaction(async (tx) => {
      const campaign = await this.repo.findCampaignByIdTx(tx, campaignId);
      if (!campaign) {
        throw new NotFoundError("Notification campaign not found.");
      }

      const now = new Date();
      const requeuedCount =
        await this.repo.requeueFailedPushDeliveriesTx(tx, campaignId, now);
      if (requeuedCount === 0) {
        throw new ConflictError(
          "No failed or undelivered push deliveries are available to retry."
        );
      }

      const updated = await this.repo.findCampaignByIdTx(tx, campaignId);
      if (!updated) {
        throw new NotFoundError("Notification campaign not found.");
      }

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "CAMPAIGN_PUSH_RETRY_QUEUED",
          targetType: "notification_campaign",
          targetId: campaignId,
          reason: "Failed push deliveries requeued for provider retry",
          requestId: context.requestId,
          ip: context.ip,
          after: {
            requeuedCount,
            pushStatus: updated.pushStatus,
          },
        },
        tx
      );

      return {
        campaign: toAdminNotificationCampaignDto(updated),
        requeuedCount,
      };
    });
  }

  async processPendingPushDeliveries(
    limit = 25
  ): Promise<AdminPushProcessingSummaryDto> {
    const availability = this.pushProvider.getAvailability();
    const summary: AdminPushProcessingSummaryDto = {
      provider: availability.provider,
      providerStatus: availability.status,
      processed: 0,
      delivered: 0,
      retryScheduled: 0,
      failed: 0,
      deadLetter: 0,
      notConfigured: 0,
    };
    if (availability.status !== "AVAILABLE") {
      return summary;
    }

    const boundedLimit = Number.isFinite(limit)
      ? Math.min(100, Math.max(1, Math.trunc(limit)))
      : 25;
    const now = new Date();
    const dueDeliveries = await this.repo.findDuePushDeliveries(
      boundedLimit,
      now
    );

    for (const delivery of dueDeliveries) {
      const claimed = await this.repo.claimPushDelivery(delivery.id, now);
      if (!claimed) {
        continue;
      }

      const attemptCount = delivery.attemptCount + 1;
      let result: PushSendResult;
      if (!delivery.userId) {
        result = {
          outcome: "PERMANENT_FAILURE",
          provider: this.pushProvider.provider,
          providerErrorCode: "RECIPIENT_UNAVAILABLE",
          errorMessage: "Push recipient is unavailable.",
        };
      } else {
        try {
          result = await this.pushProvider.send({
            deliveryId: delivery.id,
            campaignId: delivery.campaignId,
            userId: delivery.userId,
            titleBn: delivery.campaign.titleBn,
            bodyBn: delivery.campaign.bodyBn,
          });
        } catch (err) {
          result = {
            outcome: "RETRYABLE_FAILURE",
            provider: this.pushProvider.provider,
            providerErrorCode: "PROVIDER_EXCEPTION",
            errorMessage:
              err instanceof Error ? err.message : String(err),
          };
        }
      }

      const update = resolvePushDeliveryUpdate({
        attemptCount,
        maxAttempts: delivery.maxAttempts,
        result,
        now,
      });
      await this.repo.withTransaction(async (tx) => {
        await this.repo.completePushDeliveryTx(tx, delivery.id, update);
        await this.repo.refreshCampaignPushAggregateTx(
          tx,
          delivery.campaignId,
          now
        );
      });

      summary.processed += 1;
      if (update.status === NotificationDeliveryStatus.DELIVERED) {
        summary.delivered += 1;
      } else if (
        update.status === NotificationDeliveryStatus.RETRY_PENDING
      ) {
        summary.retryScheduled += 1;
      } else if (update.status === NotificationDeliveryStatus.FAILED) {
        summary.failed += 1;
      } else if (update.status === NotificationDeliveryStatus.DEAD_LETTER) {
        summary.deadLetter += 1;
      } else if (
        update.status === NotificationDeliveryStatus.NOT_CONFIGURED
      ) {
        summary.notConfigured += 1;
      }
    }

    return summary;
  }
}

export const adminContentCampaignService =
  new AdminContentCampaignService();
