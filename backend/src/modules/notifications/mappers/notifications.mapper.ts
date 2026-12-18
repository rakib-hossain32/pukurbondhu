import type { Notification } from "../../../../generated/prisma/client.js";
import type { NotificationDto } from "../dto/notifications.dto.js";

export function toNotificationDto(record: Notification): NotificationDto {
  return {
    id: record.id,
    userId: record.userId,
    farmId: record.farmId,
    targetRole: record.targetRole,
    tone: record.tone,
    titleBn: record.titleBn,
    bodyBn: record.bodyBn,
    deepLinkScreen: record.deepLinkScreen,
    readAt: record.readAt,
    campaignId: record.campaignId,
    createdAt: record.createdAt,
  };
}
