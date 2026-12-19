import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import type {
  AdminAnnouncementDto,
  AdminCampaignAudiencePreviewDto,
  AdminCampaignDeliveryDto,
  AdminCampaignDetailDto,
  AdminCampaignDispatchResultDto,
  AdminContentRevisionDto,
  AdminNotificationCampaignDto,
  AdminSpeciesDto,
} from "../dto/content.dto.js";
import type {
  ContentArchiveInput,
  ContentNoteInput,
  ContentReviewInput,
  CreateAnnouncementInput,
  CreateCampaignInput,
  DispatchCampaignInput,
  ListCampaignDeliveriesQuery,
  UpdateAnnouncementInput,
  UpdateSpeciesInput,
  UpsertSpeciesInput,
} from "../validations/content.validation.js";
import {
  adminContentCampaignService,
  type AdminContentCampaignService,
} from "./content-campaign.service.js";
import {
  adminContentLifecycleService,
  type AdminContentLifecycleService,
} from "./content-lifecycle.service.js";

export interface AdminContentMutationContext {
  requestId: string;
  ip?: string;
  idempotencyKey?: string;
}

export class AdminContentService {
  constructor(
    private readonly lifecycle: AdminContentLifecycleService = adminContentLifecycleService,
    private readonly campaigns: AdminContentCampaignService = adminContentCampaignService
  ) {}

  listSpecies(): Promise<AdminSpeciesDto[]> {
    return this.lifecycle.listSpecies();
  }

  upsertSpecies(
    body: UpsertSpeciesInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminSpeciesDto> {
    return this.lifecycle.upsertSpecies(body, actor, context);
  }

  updateSpecies(
    speciesId: string,
    body: UpdateSpeciesInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminSpeciesDto> {
    return this.lifecycle.updateSpecies(speciesId, body, actor, context);
  }

  submitSpeciesReview(
    speciesId: string,
    body: ContentNoteInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminSpeciesDto> {
    return this.lifecycle.submitSpeciesReview(
      speciesId,
      body,
      actor,
      context
    );
  }

  reviewSpecies(
    speciesId: string,
    body: ContentReviewInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminSpeciesDto> {
    return this.lifecycle.reviewSpecies(speciesId, body, actor, context);
  }

  publishSpecies(
    speciesId: string,
    body: ContentNoteInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminSpeciesDto> {
    return this.lifecycle.publishSpecies(speciesId, body, actor, context);
  }

  archiveSpecies(
    speciesId: string,
    body: ContentArchiveInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminSpeciesDto> {
    return this.lifecycle.archiveSpecies(speciesId, body, actor, context);
  }

  listSpeciesRevisions(
    speciesId: string,
    limit: number
  ): Promise<AdminContentRevisionDto[]> {
    return this.lifecycle.listSpeciesRevisions(speciesId, limit);
  }

  listAnnouncements(): Promise<AdminAnnouncementDto[]> {
    return this.lifecycle.listAnnouncements();
  }

  createAnnouncement(
    body: CreateAnnouncementInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    return this.lifecycle.createAnnouncement(body, actor, context);
  }

  updateAnnouncement(
    announcementId: string,
    body: UpdateAnnouncementInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    return this.lifecycle.updateAnnouncement(
      announcementId,
      body,
      actor,
      context
    );
  }

  submitAnnouncementReview(
    announcementId: string,
    body: ContentNoteInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    return this.lifecycle.submitAnnouncementReview(
      announcementId,
      body,
      actor,
      context
    );
  }

  reviewAnnouncement(
    announcementId: string,
    body: ContentReviewInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    return this.lifecycle.reviewAnnouncement(
      announcementId,
      body,
      actor,
      context
    );
  }

  publishAnnouncement(
    announcementId: string,
    body: ContentNoteInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    return this.lifecycle.publishAnnouncement(
      announcementId,
      body,
      actor,
      context
    );
  }

  archiveAnnouncement(
    announcementId: string,
    body: ContentArchiveInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    return this.lifecycle.archiveAnnouncement(
      announcementId,
      body,
      actor,
      context
    );
  }

  listAnnouncementRevisions(
    announcementId: string,
    limit: number
  ): Promise<AdminContentRevisionDto[]> {
    return this.lifecycle.listAnnouncementRevisions(announcementId, limit);
  }

  listCampaigns(): Promise<AdminNotificationCampaignDto[]> {
    return this.campaigns.listCampaigns();
  }

  createCampaign(
    body: CreateCampaignInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminNotificationCampaignDto> {
    return this.campaigns.createCampaign(body, actor, context);
  }

  previewCampaignAudience(
    campaignId: string,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminCampaignAudiencePreviewDto> {
    return this.campaigns.previewCampaignAudience(
      campaignId,
      actor,
      context
    );
  }

  dispatchCampaign(
    campaignId: string,
    body: DispatchCampaignInput,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<AdminCampaignDispatchResultDto> {
    return this.campaigns.dispatchCampaign(campaignId, body, actor, context);
  }

  getCampaignDetail(
    campaignId: string
  ): Promise<AdminCampaignDetailDto> {
    return this.campaigns.getCampaignDetail(campaignId);
  }

  listCampaignDeliveries(
    campaignId: string,
    query: ListCampaignDeliveriesQuery,
    actor: AuthenticatedAdminUser
  ): Promise<{
    deliveries: AdminCampaignDeliveryDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    return this.campaigns.listCampaignDeliveries(campaignId, query, actor);
  }

  retryCampaignPush(
    campaignId: string,
    actor: AuthenticatedAdminUser,
    context: AdminContentMutationContext
  ): Promise<{
    campaign: AdminNotificationCampaignDto;
    requeuedCount: number;
  }> {
    return this.campaigns.retryCampaignPush(campaignId, actor, context);
  }
}

export const adminContentService = new AdminContentService();
