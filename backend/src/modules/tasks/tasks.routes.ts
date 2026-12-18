import { Router } from "express";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { tasksController } from "./controllers/tasks.controller.js";
import { CreateTaskSchema } from "./validations/tasks.validation.js";

export function createTasksRouter(): Router {
  const router = Router();

  router.get(
    "/farms/:farmId/tasks",
    requireMobileAuth,
    requireFarmAction("task_complete"),
    tasksController.listByFarm
  );

  router.post(
    "/farms/:farmId/tasks",
    requireMobileAuth,
    requireFarmAction("task_manage"),
    validateBody(CreateTaskSchema),
    tasksController.create
  );

  router.post(
    "/tasks/:taskId/complete",
    requireMobileAuth,
    tasksController.complete
  );

  return router;
}
