import type {
  Announcement,
  ContentRevision,
  NotificationDelivery,
  NotificationCampaign,
  Species,
} from "../../../../../generated/prisma/client.js";
import type {
  AdminCampaignAudienceCriteriaDto,
  AdminCampaignDeliveryDto,
  AdminAnnouncementDto,
  AdminContentRevisionDto,
  AdminNotificationCampaignDto,
  AdminSpeciesDto,
} from "../dto/content.dto.js";

export function toAdminSpeciesDto(record: Species): AdminSpeciesDto {
  return {
    id: record.id,
    code: record.code,
    nameBn: record.nameBn,
    nameEn: record.nameEn,
    scientificName: record.scientificName,
    category: record.category,
    referencePhMin: record.referencePhMin,
    referencePhMax: record.referencePhMax,
    referenceDoMinMgL: record.referenceDoMinMgL,
    advisoryNotesBn: record.advisoryNotesBn,
    advisorySource: record.advisorySource,
    isPublished: record.isPublished,
    status: record.status,
    lifecycleState: record.lifecycleState,
    version: record.version,
    updatedByAdminId: record.updatedByAdminId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function toAdminAnnouncementDto(
  record: Announcement
): AdminAnnouncementDto {
  return {
    id: record.id,
    titleBn: record.titleBn,
    titleEn: record.titleEn,
    bodyBn: record.bodyBn,
    bodyEn: record.bodyEn,
    category: record.category,
    audienceRole: record.audienceRole,
    isPublished: record.isPublished,
    publishAt: record.publishAt,
    expiresAt: record.expiresAt,
    lifecycleState: record.lifecycleState,
    version: record.version,
    createdByAdminId: record.createdByAdminId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function toAdminNotificationCampaignDto(
  record: NotificationCampaign
): AdminNotificationCampaignDto {
  const storedCriteria = parseAudienceCriteria(record.audienceCriteriaJson);
  return {
    id: record.id,
    titleBn: record.titleBn,
    titleEn: record.titleEn,
    bodyBn: record.bodyBn,
    bodyEn: record.bodyEn,
    targetRole: record.targetRole,
    targetDistrict: record.targetDistrict,
    targetPlan: record.targetPlan,
    status: record.status,
    scheduledAt: record.scheduledAt,
    sentAt: record.sentAt,
    inAppDeliveredCount: record.inAppDeliveredCount,
    pushStatus: record.pushStatus,
    audienceCriteria: storedCriteria ?? {
      targetRole: record.targetRole,
      targetDistrict: record.targetDistrict,
      targetPlan: record.targetPlan,
    },
    audienceHash: record.audienceHash,
    audienceCount: record.audienceCount,
    audiencePreviewedAt: record.audiencePreviewedAt,
    pushAttemptedAt: record.pushAttemptedAt,
    pushCompletedAt: record.pushCompletedAt,
    pushLastError: record.pushLastError,
    createdByAdminId: record.createdByAdminId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function toAdminContentRevisionDto(
  record: ContentRevision
): AdminContentRevisionDto {
  return {
    id: record.id,
    contentType: record.contentType,
    contentId: record.contentId,
    version: record.version,
    action: record.action,
    fromState: record.fromState,
    toState: record.toState,
    snapshot: record.snapshotJson,
    changeNote: record.changeNote,
    changedByAdminId: record.changedByAdminId,
    createdAt: record.createdAt,
  };
}

export function toAdminCampaignDeliveryDto(
  record: NotificationDelivery,
  recipientRef: string,
  includeUserId: boolean
): AdminCampaignDeliveryDto {
  return {
    id: record.id,
    campaignId: record.campaignId,
    userId: includeUserId ? record.userId : null,
    recipientRef,
    channel: record.channel,
    status: record.status,
    attemptCount: record.attemptCount,
    maxAttempts: record.maxAttempts,
    nextAttemptAt: record.nextAttemptAt,
    lastAttemptAt: record.lastAttemptAt,
    deliveredAt: record.deliveredAt,
    provider: record.provider,
    providerMessageId: record.providerMessageId,
    providerStatusCode: record.providerStatusCode,
    providerErrorCode: record.providerErrorCode,
    providerResponse: record.providerResponseJson,
    lastError: record.lastError,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function parseAudienceCriteria(
  value: unknown
): AdminCampaignAudienceCriteriaDto | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.targetRole !== "string") {
    return null;
  }
  return {
    targetRole: record.targetRole,
    targetDistrict:
      typeof record.targetDistrict === "string"
        ? record.targetDistrict
        : null,
    targetPlan: typeof record.targetPlan === "string" ? record.targetPlan : null,
  };
}
