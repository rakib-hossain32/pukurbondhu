import {
  CampaignStatus,
  ContentEntityType,
  FarmRole,
  NotificationChannel,
  NotificationDeliveryStatus,
  SpeciesCategory,
  SubscriptionPlan,
  type Announcement,
  type ContentRevision,
  type NotificationCampaign,
  type NotificationDelivery,
  Prisma,
  type Species,
} from "../../../../../generated/prisma/client.js";
import { ConflictError } from "../../../../common/errors/app-error.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type {
  CampaignAudienceCriteria,
  CampaignAudienceUser,
} from "../domain/campaign-audience.js";
import {
  isKnownFarmRole,
  isKnownSubscriptionPlan,
} from "../domain/campaign-audience.js";
import type { PushDeliveryUpdate } from "../domain/push-delivery-policy.js";

export interface SpeciesContentData {
  nameBn: string;
  nameEn: string;
  scientificName: string;
  category: SpeciesCategory;
  referencePhMin?: number | null;
  referencePhMax?: number | null;
  referenceDoMinMgL?: number | null;
  advisoryNotesBn: string;
  advisorySource: string;
}

export interface AnnouncementContentData {
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  bodyEn: string;
  category: string;
  audienceRole: string;
  expiresAt?: Date | null;
}

export class AdminContentRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findSpecies(): Promise<Species[]> {
    return getPrisma().species.findMany({ orderBy: { nameEn: "asc" } });
  }

  findSpeciesById(speciesId: string): Promise<Species | null> {
    return getPrisma().species.findUnique({ where: { id: speciesId } });
  }

  findSpeciesByIdTx(
    tx: Prisma.TransactionClient,
    speciesId: string
  ): Promise<Species | null> {
    return tx.species.findUnique({ where: { id: speciesId } });
  }

  findSpeciesByCodeTx(
    tx: Prisma.TransactionClient,
    code: string
  ): Promise<Species | null> {
    return tx.species.findUnique({ where: { code } });
  }

  createSpeciesTx(
    tx: Prisma.TransactionClient,
    data: Prisma.SpeciesUncheckedCreateInput
  ): Promise<Species> {
    return tx.species.create({ data });
  }

  async updateSpeciesWithVersionTx(
    tx: Prisma.TransactionClient,
    speciesId: string,
    expectedVersion: number,
    data: Prisma.SpeciesUncheckedUpdateInput
  ): Promise<Species> {
    const changed = await tx.species.updateMany({
      where: { id: speciesId, version: expectedVersion },
      data: {
        ...data,
        version: { increment: 1 },
      },
    });
    if (changed.count !== 1) {
      throw new ConflictError(
        "Species content changed before this update could be applied."
      );
    }
    return tx.species.findUniqueOrThrow({ where: { id: speciesId } });
  }

  findAnnouncements(take: number): Promise<Announcement[]> {
    return getPrisma().announcement.findMany({
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  findAnnouncementById(
    announcementId: string
  ): Promise<Announcement | null> {
    return getPrisma().announcement.findUnique({
      where: { id: announcementId },
    });
  }

  findAnnouncementByIdTx(
    tx: Prisma.TransactionClient,
    announcementId: string
  ): Promise<Announcement | null> {
    return tx.announcement.findUnique({ where: { id: announcementId } });
  }

  createAnnouncementTx(
    tx: Prisma.TransactionClient,
    data: Prisma.AnnouncementUncheckedCreateInput
  ): Promise<Announcement> {
    return tx.announcement.create({ data });
  }

  async updateAnnouncementWithVersionTx(
    tx: Prisma.TransactionClient,
    announcementId: string,
    expectedVersion: number,
    data: Prisma.AnnouncementUncheckedUpdateInput
  ): Promise<Announcement> {
    const changed = await tx.announcement.updateMany({
      where: { id: announcementId, version: expectedVersion },
      data: {
        ...data,
        version: { increment: 1 },
      },
    });
    if (changed.count !== 1) {
      throw new ConflictError(
        "Announcement content changed before this update could be applied."
      );
    }
    return tx.announcement.findUniqueOrThrow({
      where: { id: announcementId },
    });
  }

  createContentRevisionTx(
    tx: Prisma.TransactionClient,
    data: Prisma.ContentRevisionUncheckedCreateInput
  ): Promise<ContentRevision> {
    return tx.contentRevision.create({ data });
  }

  findContentRevisions(
    contentType: ContentEntityType,
    contentId: string,
    limit: number
  ): Promise<ContentRevision[]> {
    return getPrisma().contentRevision.findMany({
      where: { contentType, contentId },
      orderBy: { version: "desc" },
      take: limit,
    });
  }

  findCampaigns(take: number): Promise<NotificationCampaign[]> {
    return getPrisma().notificationCampaign.findMany({
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  findCampaignById(
    campaignId: string
  ): Promise<NotificationCampaign | null> {
    return getPrisma().notificationCampaign.findUnique({
      where: { id: campaignId },
    });
  }

  findCampaignByIdTx(
    tx: Prisma.TransactionClient,
    campaignId: string
  ): Promise<NotificationCampaign | null> {
    return tx.notificationCampaign.findUnique({ where: { id: campaignId } });
  }

  createCampaignTx(
    tx: Prisma.TransactionClient,
    data: Prisma.NotificationCampaignUncheckedCreateInput
  ): Promise<NotificationCampaign> {
    return tx.notificationCampaign.create({ data });
  }

  updateCampaignAudiencePreviewTx(
    tx: Prisma.TransactionClient,
    campaignId: string,
    params: {
      criteria: CampaignAudienceCriteria;
      audienceHash: string;
      audienceCount: number;
      previewedAt: Date;
    }
  ): Promise<NotificationCampaign> {
    return tx.notificationCampaign.update({
      where: { id: campaignId },
      data: {
        audienceCriteriaJson: params.criteria as unknown as Prisma.InputJsonValue,
        audienceHash: params.audienceHash,
        audienceCount: params.audienceCount,
        audiencePreviewedAt: params.previewedAt,
      },
    });
  }

  private buildAudienceWhere(
    criteria: CampaignAudienceCriteria
  ): Prisma.UserWhereInput | null {
    const where: Prisma.UserWhereInput = { status: "ACTIVE" };
    const targetRole = criteria.targetRole.trim().toUpperCase();
    if (targetRole !== "ALL") {
      if (!isKnownFarmRole(targetRole)) {
        return null;
      }
      where.activeRole = targetRole as FarmRole;
    }

    const targetDistrict = criteria.targetDistrict?.trim();
    const targetPlan = criteria.targetPlan?.trim().toUpperCase();
    if (targetPlan && !isKnownSubscriptionPlan(targetPlan)) {
      return null;
    }

    if (targetDistrict || targetPlan) {
      const farmWhere: Prisma.FarmWhereInput = { status: "ACTIVE" };
      if (targetDistrict) {
        farmWhere.districtBn = {
          equals: targetDistrict,
          mode: "insensitive",
        };
      }
      if (targetPlan) {
        farmWhere.subscription = {
          is: {
            plan: targetPlan as SubscriptionPlan,
            status: { in: ["ACTIVE", "TRIALING"] },
          },
        };
      }

      where.OR = [
        { ownedFarms: { some: farmWhere } },
        {
          memberships: {
            some: {
              status: "ACTIVE",
              inviteStatus: "ACCEPTED",
              farm: { is: farmWhere },
            },
          },
        },
      ];
    }

    return where;
  }

  async findAudienceUsersForCriteriaTx(
    tx: Prisma.TransactionClient,
    criteria: CampaignAudienceCriteria
  ): Promise<CampaignAudienceUser[]> {
    const where = this.buildAudienceWhere(criteria);
    if (!where) {
      return [];
    }
    const users = await tx.user.findMany({
      where,
      select: { id: true, activeRole: true },
      orderBy: { id: "asc" },
    });
    return users.map((user) => ({
      id: user.id,
      activeRole: user.activeRole,
    }));
  }

  async findAudienceUsersForCriteria(
    criteria: CampaignAudienceCriteria
  ): Promise<CampaignAudienceUser[]> {
    const where = this.buildAudienceWhere(criteria);
    if (!where) {
      return [];
    }
    const users = await getPrisma().user.findMany({
      where,
      select: { id: true, activeRole: true },
      orderBy: { id: "asc" },
    });
    return users.map((user) => ({
      id: user.id,
      activeRole: user.activeRole,
    }));
  }

  async claimCampaignDispatchTx(
    tx: Prisma.TransactionClient,
    params: {
      campaignId: string;
      status: CampaignStatus;
      sentAt: Date;
      recipientCount: number;
      pushStatus: string;
      criteria: CampaignAudienceCriteria;
      audienceHash: string;
      pushAttemptedAt: Date | null;
      pushCompletedAt: Date | null;
      pushLastError: string | null;
    }
  ): Promise<void> {
    const claimed = await tx.notificationCampaign.updateMany({
      where: {
        id: params.campaignId,
        status: { in: [CampaignStatus.DRAFT, CampaignStatus.SCHEDULED] },
        sentAt: null,
      },
      data: {
        status: params.status,
        sentAt: params.sentAt,
        inAppDeliveredCount: params.recipientCount,
        pushStatus: params.pushStatus,
        audienceCriteriaJson: params.criteria as unknown as Prisma.InputJsonValue,
        audienceHash: params.audienceHash,
        audienceCount: params.recipientCount,
        pushAttemptedAt: params.pushAttemptedAt,
        pushCompletedAt: params.pushCompletedAt,
        pushLastError: params.pushLastError,
      },
    });
    if (claimed.count !== 1) {
      throw new ConflictError(
        "Notification campaign has already been dispatched."
      );
    }
  }

  async createCampaignNotificationsTx(
    tx: Prisma.TransactionClient,
    params: {
      campaignId: string;
      titleBn: string;
      bodyBn: string;
      targetRole: string;
      userIds: readonly string[];
    }
  ): Promise<void> {
    if (params.userIds.length === 0) {
      return;
    }
    await tx.notification.createMany({
      data: params.userIds.map((userId) => ({
        userId,
        targetRole: params.targetRole.toLowerCase(),
        tone: "info",
        titleBn: params.titleBn,
        bodyBn: params.bodyBn,
        campaignId: params.campaignId,
      })),
    });
  }

  findCampaignNotificationsTx(
    tx: Prisma.TransactionClient,
    campaignId: string,
    userIds: readonly string[]
  ): Promise<Array<{ id: string; userId: string | null }>> {
    if (userIds.length === 0) {
      return Promise.resolve([]);
    }
    return tx.notification.findMany({
      where: {
        campaignId,
        userId: { in: [...userIds] },
      },
      select: { id: true, userId: true },
    });
  }

  async createNotificationDeliveriesTx(
    tx: Prisma.TransactionClient,
    data: Prisma.NotificationDeliveryCreateManyInput[]
  ): Promise<number> {
    if (data.length === 0) {
      return 0;
    }
    const result = await tx.notificationDelivery.createMany({
      data,
      skipDuplicates: true,
    });
    return result.count;
  }

  async findCampaignDeliveries(
    campaignId: string,
    filters: {
      channel?: NotificationChannel;
      status?: NotificationDeliveryStatus;
      page: number;
      pageSize: number;
    }
  ): Promise<{ deliveries: NotificationDelivery[]; total: number }> {
    const where: Prisma.NotificationDeliveryWhereInput = { campaignId };
    if (filters.channel) {
      where.channel = filters.channel;
    }
    if (filters.status) {
      where.status = filters.status;
    }
    const [deliveries, total] = await Promise.all([
      getPrisma().notificationDelivery.findMany({
        where,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
      }),
      getPrisma().notificationDelivery.count({ where }),
    ]);
    return { deliveries, total };
  }

  async groupCampaignDeliveriesByChannelStatus(
    campaignId: string
  ): Promise<Array<{ channel: string; status: string; count: number }>> {
    const rows = await getPrisma().notificationDelivery.groupBy({
      by: ["channel", "status"],
      where: { campaignId },
      _count: { _all: true },
    });
    return rows.map((row) => ({
      channel: row.channel,
      status: row.status,
      count: row._count._all,
    }));
  }

  findDuePushDeliveries(limit: number, now: Date) {
    return getPrisma().notificationDelivery.findMany({
      where: {
        channel: NotificationChannel.PUSH,
        status: {
          in: [
            NotificationDeliveryStatus.PENDING,
            NotificationDeliveryStatus.RETRY_PENDING,
          ],
        },
        nextAttemptAt: { lte: now },
      },
      orderBy: [{ nextAttemptAt: "asc" }, { createdAt: "asc" }],
      take: limit,
      include: {
        campaign: {
          select: { id: true, titleBn: true, bodyBn: true },
        },
      },
    });
  }

  async claimPushDelivery(
    deliveryId: string,
    now: Date
  ): Promise<boolean> {
    const claimed = await getPrisma().notificationDelivery.updateMany({
      where: {
        id: deliveryId,
        channel: NotificationChannel.PUSH,
        status: {
          in: [
            NotificationDeliveryStatus.PENDING,
            NotificationDeliveryStatus.RETRY_PENDING,
          ],
        },
        nextAttemptAt: { lte: now },
      },
      data: {
        status: NotificationDeliveryStatus.PROCESSING,
        attemptCount: { increment: 1 },
        lastAttemptAt: now,
      },
    });
    return claimed.count === 1;
  }

  completePushDeliveryTx(
    tx: Prisma.TransactionClient,
    deliveryId: string,
    update: PushDeliveryUpdate
  ): Promise<NotificationDelivery> {
    return tx.notificationDelivery.update({
      where: { id: deliveryId },
      data: {
        status: update.status,
        nextAttemptAt: update.nextAttemptAt,
        deliveredAt: update.deliveredAt,
        provider: update.provider,
        providerMessageId: update.providerMessageId,
        providerStatusCode: update.providerStatusCode,
        providerErrorCode: update.providerErrorCode,
        providerResponseJson:
          update.providerResponseJson as Prisma.InputJsonValue,
        lastError: update.lastError,
      },
    });
  }

  refreshCampaignPushAggregateTx(
    tx: Prisma.TransactionClient,
    campaignId: string,
    now: Date
  ): Promise<NotificationCampaign> {
    return this.refreshCampaignPushAggregateWithClient(tx, campaignId, now);
  }

  private async refreshCampaignPushAggregateWithClient(
    client: Prisma.TransactionClient,
    campaignId: string,
    now: Date
  ): Promise<NotificationCampaign> {
    const rows = await client.notificationDelivery.groupBy({
      by: ["status"],
      where: {
        campaignId,
        channel: NotificationChannel.PUSH,
      },
      _count: { _all: true },
    });
    const counts = new Map<string, number>();
    for (const row of rows) {
      counts.set(row.status, row._count._all);
    }

    const pending =
      (counts.get(NotificationDeliveryStatus.PENDING) ?? 0) +
      (counts.get(NotificationDeliveryStatus.PROCESSING) ?? 0) +
      (counts.get(NotificationDeliveryStatus.RETRY_PENDING) ?? 0);
    const delivered = counts.get(NotificationDeliveryStatus.DELIVERED) ?? 0;
    const failed = counts.get(NotificationDeliveryStatus.FAILED) ?? 0;
    const deadLetter = counts.get(NotificationDeliveryStatus.DEAD_LETTER) ?? 0;
    const notConfigured =
      counts.get(NotificationDeliveryStatus.NOT_CONFIGURED) ?? 0;
    const total = pending + delivered + failed + deadLetter + notConfigured;

    let status: CampaignStatus;
    let pushStatus: string;
    let pushCompletedAt: Date | null;

    if (total === 0) {
      status = CampaignStatus.SENT;
      pushStatus = "NOT_APPLICABLE";
      pushCompletedAt = now;
    } else if (pending > 0) {
      status = CampaignStatus.PROCESSING;
      pushStatus = "PENDING";
      pushCompletedAt = null;
    } else if (failed + deadLetter > 0) {
      status = CampaignStatus.PARTIAL_FAILED;
      pushStatus = delivered > 0 ? "PARTIAL_FAILURE" : "FAILED";
      pushCompletedAt = now;
    } else if (notConfigured > 0) {
      status = CampaignStatus.PARTIAL_NOT_CONFIGURED;
      pushStatus = "NOT_CONFIGURED";
      pushCompletedAt = now;
    } else {
      status = CampaignStatus.SENT;
      pushStatus = "SENT";
      pushCompletedAt = now;
    }

    let pushLastError: string | null = null;
    if (failed + deadLetter > 0) {
      const latestFailure = await client.notificationDelivery.findFirst({
        where: {
          campaignId,
          channel: NotificationChannel.PUSH,
          status: {
            in: [
              NotificationDeliveryStatus.FAILED,
              NotificationDeliveryStatus.DEAD_LETTER,
            ],
          },
          lastError: { not: null },
        },
        orderBy: { updatedAt: "desc" },
        select: { lastError: true },
      });
      pushLastError = latestFailure?.lastError ?? null;
    }

    return client.notificationCampaign.update({
      where: { id: campaignId },
      data: {
        status,
        pushStatus,
        pushCompletedAt,
        pushLastError,
      },
    });
  }

  async requeueFailedPushDeliveriesTx(
    tx: Prisma.TransactionClient,
    campaignId: string,
    now: Date
  ): Promise<number> {
    const requeued = await tx.notificationDelivery.updateMany({
      where: {
        campaignId,
        channel: NotificationChannel.PUSH,
        status: {
          in: [
            NotificationDeliveryStatus.FAILED,
            NotificationDeliveryStatus.DEAD_LETTER,
            NotificationDeliveryStatus.NOT_CONFIGURED,
          ],
        },
      },
      data: {
        status: NotificationDeliveryStatus.PENDING,
        attemptCount: 0,
        nextAttemptAt: now,
        lastAttemptAt: null,
        deliveredAt: null,
        providerMessageId: null,
        providerStatusCode: null,
        providerErrorCode: null,
        providerResponseJson: Prisma.DbNull,
        lastError: null,
      },
    });
    if (requeued.count > 0) {
      await tx.notificationCampaign.update({
        where: { id: campaignId },
        data: {
          status: CampaignStatus.PROCESSING,
          pushStatus: "PENDING",
          pushCompletedAt: null,
          pushLastError: null,
        },
      });
    }
    return requeued.count;
  }
}

export const adminContentRepository = new AdminContentRepository();
