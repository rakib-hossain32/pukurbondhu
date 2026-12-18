import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { tasksService, type TasksService } from "../services/tasks.service.js";
import type { CreateTaskInput } from "../validations/tasks.validation.js";

export class TasksController {
  constructor(private readonly service: TasksService = tasksService) {}

  listByFarm = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.farmContext) {
        throw new UnauthorizedError();
      }
      const tasks = await this.service.listTasks(
        getUuidParam(req, "farmId"),
        req.farmContext
      );
      res.status(200).json({ tasks, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const task = await this.service.createTask(
        getUuidParam(req, "farmId"),
        req.body as CreateTaskInput
      );
      res.status(201).json({ task, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  complete = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const task = await this.service.completeTask(
        getUuidParam(req, "taskId"),
        req.mobileUser.id
      );
      res.status(200).json({ task, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const tasksController = new TasksController();
