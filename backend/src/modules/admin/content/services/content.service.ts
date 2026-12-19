import { env } from "../../../../config/env.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import type {
  AdminAnnouncementDto,
  AdminNotificationCampaignDto,
  AdminSpeciesDto,
} from "../dto/content.dto.js";
import {
  toAdminAnnouncementDto,
  toAdminNotificationCampaignDto,
  toAdminSpeciesDto,
} from "../mappers/content.mapper.js";
import {
  adminContentRepository,
  type AdminContentRepository,
} from "../repositories/content.repository.js";
import type {
  CreateAnnouncementInput,
  CreateCampaignInput,
  UpsertSpeciesInput,
} from "../validations/content.validation.js";

export class AdminContentService {
  constructor(
    private readonly repo: AdminContentRepository = adminContentRepository
  ) {}

  async listSpecies(): Promise<AdminSpeciesDto[]> {
    const species = await this.repo.findSpecies();
    return species.map(toAdminSpeciesDto);
  }

  async upsertSpecies(
    body: UpsertSpeciesInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminSpeciesDto> {
    const species = await this.repo.upsertSpecies(body, actor.id);

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "SPECIES_CATALOG_UPSERTED",
      targetType: "species",
      targetId: species.id,
      reason: `Updated species ${species.code}`,
      requestId: context.requestId,
      ip: context.ip,
      after: { code: species.code, isPublished: species.isPublished },
    });

    return toAdminSpeciesDto(species);
  }

  async listAnnouncements(): Promise<AdminAnnouncementDto[]> {
    const announcements = await this.repo.findAnnouncements(50);
    return announcements.map(toAdminAnnouncementDto);
  }

  async createAnnouncement(
    body: CreateAnnouncementInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminAnnouncementDto> {
    const announcement = await this.repo.createAnnouncement(
      body,
      actor.id,
      body.isPublished ? new Date() : null
    );

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "ANNOUNCEMENT_CREATED",
      targetType: "announcement",
      targetId: announcement.id,
      reason: "Published/drafted platform advisory",
      requestId: context.requestId,
      ip: context.ip,
      after: {
        titleEn: announcement.titleEn,
        isPublished: announcement.isPublished,
      },
    });

    return toAdminAnnouncementDto(announcement);
  }

  async listCampaigns(): Promise<AdminNotificationCampaignDto[]> {
    const campaigns = await this.repo.findCampaigns(50);
    return campaigns.map(toAdminNotificationCampaignDto);
  }

  async createCampaign(
    body: CreateCampaignInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminNotificationCampaignDto> {
    const campaign = await this.repo.createCampaign(
      body,
      actor.id,
      env.integrations.fcmConfigured ? "READY" : "NOT_CONFIGURED"
    );

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "CAMPAIGN_CREATED",
      targetType: "notification_campaign",
      targetId: campaign.id,
      reason: "Notification campaign created",
      requestId: context.requestId,
      ip: context.ip,
    });

    return toAdminNotificationCampaignDto(campaign);
  }

  async dispatchCampaign(
    campaignId: string,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminNotificationCampaignDto> {
    const campaign = await this.repo.findCampaignOrThrow(campaignId);
    const targetUsers = await this.repo.findActiveUserIdsForCampaign(campaign);
    const fcmReady = env.integrations.fcmConfigured;

    const updated = await this.repo.withTransaction((tx) =>
      this.repo.dispatchCampaignTx(tx, {
        campaign,
        targetUserIds: targetUsers.map((u) => u.id),
        fcmReady,
      })
    );

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "CAMPAIGN_DISPATCHED",
      targetType: "notification_campaign",
      targetId: campaignId,
      reason: `Dispatched in-app notifications (FCM=${
        fcmReady ? "SENT" : "NOT_CONFIGURED"
      })`,
      requestId: context.requestId,
      ip: context.ip,
      after: {
        inAppDeliveredCount: updated.inAppDeliveredCount,
        pushStatus: updated.pushStatus,
      },
    });

    return toAdminNotificationCampaignDto(updated);
  }
}

export const adminContentService = new AdminContentService();
