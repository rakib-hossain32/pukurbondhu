import { ForbiddenError, NotFoundError } from "../../../common/errors/app-error.js";
import {
  assertPondInScope,
  resolveFarmMembership,
} from "../../../common/guards/farm-scope.guard.js";
import type { FarmAuthContext } from "../../../types/express.js";
import type { TaskDto } from "../dto/tasks.dto.js";
import { toTaskDto } from "../mappers/tasks.mapper.js";
import {
  tasksRepository,
  type TasksRepository,
} from "../repositories/tasks.repository.js";
import type { CreateTaskInput } from "../validations/tasks.validation.js";

export class TasksService {
  constructor(private readonly repo: TasksRepository = tasksRepository) {}

  async listTasks(farmId: string, ctx: FarmAuthContext): Promise<TaskDto[]> {
    const tasks = await this.repo.findTasksForFarm({
      farmId,
      isWorker: ctx.role === "WORKER",
      assignedPondIds: ctx.assignedPondIds,
      memberId: ctx.memberId,
    });
    return tasks.map(toTaskDto);
  }

  async createTask(farmId: string, body: CreateTaskInput): Promise<TaskDto> {
    if (body.pondId) {
      const pond = await this.repo.findPondInFarm(farmId, body.pondId);
      if (!pond) {
        throw new ForbiddenError(
          "নির্বাচিত পুকুর এই খামারের অন্তর্ভুক্ত নয়।",
          "CROSS_FARM_REFERENCE_FORBIDDEN"
        );
      }
    }

    if (body.assigneeMemberId) {
      const member = await this.repo.findMemberInFarm(farmId, body.assigneeMemberId);
      if (!member) {
        throw new ForbiddenError(
          "দায়িত্বপ্রাপ্ত সদস্য এই খামারের অন্তর্ভুক্ত নন।",
          "CROSS_FARM_REFERENCE_FORBIDDEN"
        );
      }
    }

    const task = await this.repo.createTask(farmId, body);
    return toTaskDto(task);
  }

  async completeTask(taskId: string, userId: string): Promise<TaskDto> {
    const task = await this.repo.findById(taskId);
    if (!task) {
      throw new NotFoundError("কাজটি খুঁজে পাওয়া যায়নি।");
    }

    const membership = await resolveFarmMembership(userId, task.farmId);
    if (membership.role === "ACCOUNTANT") {
      throw new ForbiddenError("Accountant cannot complete operational tasks.");
    }
    if (membership.role === "WORKER" && task.pondId) {
      assertPondInScope(membership.assignedPondIds, task.pondId);
    }

    const updated = await this.repo.markCompleted(task.id, userId);
    return toTaskDto(updated);
  }
}

export const tasksService = new TasksService();
