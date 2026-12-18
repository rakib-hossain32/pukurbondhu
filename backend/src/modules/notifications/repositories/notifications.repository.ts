import { getPrisma } from "../../../database/prisma-client.js";

export class NotificationsRepository {
  findForUser(userId: string) {
    return getPrisma().notification.findMany({
      where: {
        OR: [{ userId }, { userId: null, targetRole: "all" }],
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  }

  findById(notificationId: string) {
    return getPrisma().notification.findUnique({
      where: { id: notificationId },
    });
  }

  markRead(notificationId: string) {
    return getPrisma().notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }
}

export const notificationsRepository = new NotificationsRepository();
