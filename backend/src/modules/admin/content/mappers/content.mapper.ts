import type {
  Announcement,
  NotificationCampaign,
  Species,
} from "../../../../../generated/prisma/client.js";
import type {
  AdminAnnouncementDto,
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
    createdByAdminId: record.createdByAdminId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function toAdminNotificationCampaignDto(
  record: NotificationCampaign
): AdminNotificationCampaignDto {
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
    createdByAdminId: record.createdByAdminId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}
