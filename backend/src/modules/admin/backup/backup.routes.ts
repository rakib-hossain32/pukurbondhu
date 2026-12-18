import { Router } from "express";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { adminBackupController } from "./controllers/backup.controller.js";

export function createAdminBackupRouter(): Router {
  const router = Router();

  router.get(
    "/status",
    requireAdminAuth,
    requireAdminPermission("admin.backup.read"),
    adminBackupController.status
  );

  router.get(
    "/history",
    requireAdminAuth,
    requireAdminPermission("admin.backup.read"),
    adminBackupController.history
  );

  router.post(
    "/trigger",
    requireAdminAuth,
    requireAdminPermission("admin.backup.manage"),
    adminBackupController.trigger
  );

  return router;
}
