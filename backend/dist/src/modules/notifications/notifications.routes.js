import { Router } from "express";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { notificationsController } from "./controllers/notifications.controller.js";
export function createNotificationsRouter() {
    const router = Router();
    router.get("/", requireMobileAuth, notificationsController.list);
    router.post("/:notificationId/read", requireMobileAuth, notificationsController.markRead);
    return router;
}
//# sourceMappingURL=notifications.routes.js.map