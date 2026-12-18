export interface NotificationDto {
  id: string;
  userId: string | null;
  farmId: string | null;
  targetRole: string;
  tone: string;
  titleBn: string;
  bodyBn: string;
  deepLinkScreen: string | null;
  readAt: Date | null;
  campaignId: string | null;
  createdAt: Date;
}
