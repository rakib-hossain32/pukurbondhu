import {
  CampaignStatus,
  FarmRole,
  SpeciesCategory,
  SubscriptionPlan,
  type Prisma,
} from "../../../../../generated/prisma/client.js";
import { ConflictError } from "../../../../common/errors/app-error.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type {
  CreateAnnouncementInput,
  CreateCampaignInput,
  UpsertSpeciesInput,
} from "../validations/content.validation.js";

export class AdminContentRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findSpecies() {
    return getPrisma().species.findMany({ orderBy: { nameEn: "asc" } });
  }

  upsertSpecies(body: UpsertSpeciesInput, adminId: string) {
    const data = {
      nameBn: body.nameBn,
      nameEn: body.nameEn,
      scientificName: body.scientificName,
      category: body.category as SpeciesCategory,
      referencePhMin: body.referencePhMin,
      referencePhMax: body.referencePhMax,
      referenceDoMinMgL: body.referenceDoMinMgL,
      advisoryNotesBn: body.advisoryNotesBn,
      advisorySource: body.advisorySource,
      isPublished: body.isPublished,
    };
    return getPrisma().species.upsert({
      where: { code: body.code },
      update: { ...data, updatedByAdminId: adminId },
      create: { code: body.code, ...data, updatedByAdminId: adminId },
    });
  }

  findAnnouncements(take: number) {
    return getPrisma().announcement.findMany({
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  createAnnouncement(
    body: CreateAnnouncementInput,
    adminId: string,
    publishAt: Date | null
  ) {
    return getPrisma().announcement.create({
      data: {
        titleBn: body.titleBn,
        titleEn: body.titleEn,
        bodyBn: body.bodyBn,
        bodyEn: body.bodyEn,
        category: body.category,
        audienceRole: body.audienceRole,
        isPublished: body.isPublished,
        publishAt,
        createdByAdminId: adminId,
      },
    });
  }

  findCampaigns(take: number) {
    return getPrisma().notificationCampaign.findMany({
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  createCampaign(
    body: CreateCampaignInput,
    adminId: string,
    pushStatus: string
  ) {
    return getPrisma().notificationCampaign.create({
      data: {
        titleBn: body.titleBn,
        titleEn: body.titleEn,
        bodyBn: body.bodyBn,
        bodyEn: body.bodyEn,
        targetRole: body.targetRole,
        targetDistrict: body.targetDistrict,
        targetPlan: body.targetPlan,
        pushStatus,
        createdByAdminId: adminId,
      },
    });
  }

  findCampaignOrThrow(campaignId: string) {
    return getPrisma().notificationCampaign.findUniqueOrThrow({
      where: { id: campaignId },
    });
  }

  findActiveUserIdsForCampaign(campaign: {
    targetRole: string;
    targetDistrict: string | null;
    targetPlan: string | null;
  }) {
    const where: Prisma.UserWhereInput = { status: "ACTIVE" };
    const targetRole = campaign.targetRole.trim().toUpperCase();
    if (targetRole !== "ALL") {
      if (!Object.values(FarmRole).includes(targetRole as FarmRole)) {
        return Promise.resolve([]);
      }
      where.activeRole = targetRole as FarmRole;
    }

    const targetDistrict = campaign.targetDistrict?.trim();
    const targetPlan = campaign.targetPlan?.trim().toUpperCase();
    if (targetDistrict || targetPlan) {
      if (
        targetPlan &&
        !Object.values(SubscriptionPlan).includes(
          targetPlan as SubscriptionPlan
        )
      ) {
        return Promise.resolve([]);
      }

      const farmWhere: Prisma.FarmWhereInput = { status: "ACTIVE" };
      if (targetDistrict) {
        farmWhere.districtBn = {
          equals: targetDistrict,
          mode: "insensitive",
        };
      }
      if (targetPlan) {
        farmWhere.subscription = {
          is: { plan: targetPlan as SubscriptionPlan },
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

    return getPrisma().user.findMany({
      where,
      select: { id: true },
    });
  }

  async dispatchCampaignTx(
    tx: Prisma.TransactionClient,
    params: {
      campaign: {
        id: string;
        titleBn: string;
        bodyBn: string;
        targetRole: string;
        targetDistrict: string | null;
        targetPlan: string | null;
      };
      targetUserIds: string[];
      fcmReady: boolean;
    }
  ) {
    const { campaign, targetUserIds, fcmReady } = params;
    const status = (fcmReady
      ? "SENT"
      : "PARTIAL_NOT_CONFIGURED") as CampaignStatus;
    const claimed = await tx.notificationCampaign.updateMany({
      where: {
        id: campaign.id,
        status: { in: ["DRAFT", "SCHEDULED"] },
        sentAt: null,
      },
      data: {
        status,
        sentAt: new Date(),
        inAppDeliveredCount: targetUserIds.length,
        pushStatus: fcmReady ? "SENT" : "NOT_CONFIGURED",
      },
    });
    if (claimed.count !== 1) {
      throw new ConflictError("Notification campaign has already been dispatched.");
    }

    if (targetUserIds.length > 0) {
      await tx.notification.createMany({
        data: targetUserIds.map((userId) => ({
          userId,
          targetRole: campaign.targetRole.toLowerCase(),
          tone: "info",
          titleBn: campaign.titleBn,
          bodyBn: campaign.bodyBn,
          campaignId: campaign.id,
        })),
      });
    }

    return tx.notificationCampaign.findUniqueOrThrow({
      where: { id: campaign.id },
    });
  }
}

export const adminContentRepository = new AdminContentRepository();
