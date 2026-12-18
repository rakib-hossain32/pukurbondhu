import { describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "../../../common/errors/app-error.js";
import { NotificationsService } from "../services/notifications.service.js";
import type { NotificationsRepository } from "../repositories/notifications.repository.js";

describe("NotificationsService IDOR guard", () => {
  it("prevents a user from marking or reading another user's private notification", async () => {
    const repo = {
      findById: vi.fn().mockResolvedValue({
        id: "notif-1",
        userId: "victim-user",
        targetRole: "owner",
        titleBn: "Private billing alert",
      }),
      markRead: vi.fn(),
    } as unknown as NotificationsRepository;

    const service = new NotificationsService(repo);
    await expect(
      service.markAsRead("notif-1", "attacker-user")
    ).rejects.toThrow(ForbiddenError);
  });
});
