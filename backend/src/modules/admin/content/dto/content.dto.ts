export interface AdminSpeciesDto {
  id: string;
  code: string;
  nameBn: string;
  nameEn: string;
  scientificName: string;
  category: string;
  referencePhMin: unknown | null;
  referencePhMax: unknown | null;
  referenceDoMinMgL: unknown | null;
  advisoryNotesBn: string;
  advisorySource: string;
  isPublished: boolean;
  status: string;
  lifecycleState: string;
  version: number;
  updatedByAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminAnnouncementDto {
  id: string;
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  bodyEn: string;
  category: string;
  audienceRole: string;
  isPublished: boolean;
  publishAt: Date | null;
  expiresAt: Date | null;
  lifecycleState: string;
  version: number;
  createdByAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminContentRevisionDto {
  id: string;
  contentType: string;
  contentId: string;
  version: number;
  action: string;
  fromState: string | null;
  toState: string;
  snapshot: unknown;
  changeNote: string | null;
  changedByAdminId: string | null;
  createdAt: Date;
}

export interface AdminCampaignAudienceCriteriaDto {
  targetRole: string;
  targetDistrict: string | null;
  targetPlan: string | null;
}

export interface AdminNotificationCampaignDto {
  id: string;
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  bodyEn: string;
  targetRole: string;
  targetDistrict: string | null;
  targetPlan: string | null;
  status: string;
  scheduledAt: Date | null;
  sentAt: Date | null;
  inAppDeliveredCount: number;
  pushStatus: string;
  audienceCriteria: AdminCampaignAudienceCriteriaDto;
  audienceHash: string | null;
  audienceCount: number;
  audiencePreviewedAt: Date | null;
  pushAttemptedAt: Date | null;
  pushCompletedAt: Date | null;
  pushLastError: string | null;
  createdByAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminPushProviderStatusDto {
  provider: string;
  status: string;
  reason: string;
}

export interface AdminCampaignAudiencePreviewDto {
  campaignId: string;
  criteria: AdminCampaignAudienceCriteriaDto;
  recipientCount: number;
  breakdownByRole: Record<string, number>;
  audienceHash: string;
  generatedAt: Date;
  pushProvider: AdminPushProviderStatusDto;
}

export interface AdminCampaignDeliverySummaryDto {
  total: number;
  byChannel: Record<string, number>;
  byStatus: Record<string, number>;
}

export interface AdminCampaignDetailDto {
  campaign: AdminNotificationCampaignDto;
  deliverySummary: AdminCampaignDeliverySummaryDto;
  pushProvider: AdminPushProviderStatusDto;
}

export interface AdminCampaignDeliveryDto {
  id: string;
  campaignId: string;
  userId: string | null;
  recipientRef: string;
  channel: string;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: Date | null;
  lastAttemptAt: Date | null;
  deliveredAt: Date | null;
  provider: string | null;
  providerMessageId: string | null;
  providerStatusCode: number | null;
  providerErrorCode: string | null;
  providerResponse: unknown | null;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminCampaignDispatchResultDto {
  campaign: AdminNotificationCampaignDto;
  replayed: boolean;
}

export interface AdminPushProcessingSummaryDto {
  provider: string;
  providerStatus: string;
  processed: number;
  delivered: number;
  retryScheduled: number;
  failed: number;
  deadLetter: number;
  notConfigured: number;
}
