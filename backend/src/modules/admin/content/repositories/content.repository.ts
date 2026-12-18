import {
  CampaignStatus,
  SpeciesCategory,
  type Prisma,
} from "../../../../../generated/prisma/client.js";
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

  findActiveUserIds(take: number) {
    return getPrisma().user.findMany({
      where: { status: "ACTIVE" },
      select: { id: true },
      take,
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
      };
      targetUserIds: string[];
      fcmReady: boolean;
    }
  ) {
    const { campaign, targetUserIds, fcmReady } = params;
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

    return tx.notificationCampaign.update({
      where: { id: campaign.id },
      data: {
        status: (fcmReady ? "SENT" : "PARTIAL_NOT_CONFIGURED") as CampaignStatus,
        sentAt: new Date(),
        inAppDeliveredCount: targetUserIds.length,
        pushStatus: fcmReady ? "SENT" : "NOT_CONFIGURED",
      },
    });
  }
}

export const adminContentRepository = new AdminContentRepository();
