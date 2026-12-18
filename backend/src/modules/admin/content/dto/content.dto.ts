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
  createdByAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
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
  createdByAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
