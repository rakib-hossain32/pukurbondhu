import { ForbiddenError, NotFoundError } from "../../../common/errors/app-error.js";
import type { NotificationDto } from "../dto/notifications.dto.js";
import { toNotificationDto } from "../mappers/notifications.mapper.js";
import {
  notificationsRepository,
  type NotificationsRepository,
} from "../repositories/notifications.repository.js";

export class NotificationsService {
  constructor(
    private readonly repo: NotificationsRepository = notificationsRepository
  ) {}

  async listForUser(userId: string): Promise<NotificationDto[]> {
    const records = await this.repo.findForUser(userId);
    return records.map(toNotificationDto);
  }

  async markAsRead(
    notificationId: string,
    userId: string
  ): Promise<NotificationDto> {
    const existing = await this.repo.findById(notificationId);
    if (!existing) {
      throw new NotFoundError("বিজ্ঞপ্তিটি খুঁজে পাওয়া যায়নি।");
    }

    const isOwner =
      existing.userId === userId ||
      (existing.userId === null && existing.targetRole === "all");
    if (!isOwner) {
      throw new ForbiddenError(
        "অন্য ব্যবহারকারীর বিজ্ঞপ্তি পড়ার বা পরিবর্তনের অনুমতি নেই।",
        "NOTIFICATION_FORBIDDEN"
      );
    }

    const updated = await this.repo.markRead(notificationId);
    return toNotificationDto(updated);
  }
}

export const notificationsService = new NotificationsService();
