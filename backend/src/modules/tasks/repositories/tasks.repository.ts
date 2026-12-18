import { getPrisma } from "../../../database/prisma-client.js";
import type { CreateTaskInput } from "../validations/tasks.validation.js";

export class TasksRepository {
  findTasksForFarm(params: {
    farmId: string;
    isWorker: boolean;
    assignedPondIds?: string[] | null;
    memberId?: string | null;
  }) {
    return getPrisma().task.findMany({
      where: {
        farmId: params.farmId,
        ...(params.isWorker && params.assignedPondIds
          ? {
              OR: [
                { pondId: { in: params.assignedPondIds } },
                { assigneeMemberId: params.memberId ?? undefined },
              ],
            }
          : {}),
      },
      orderBy: [{ completed: "asc" }, { dueDate: "asc" }],
    });
  }

  findPondInFarm(farmId: string, pondId: string) {
    return getPrisma().pond.findFirst({
      where: { id: pondId, farmId },
      select: { id: true },
    });
  }

  findMemberInFarm(farmId: string, memberId: string) {
    return getPrisma().farmMember.findFirst({
      where: { id: memberId, farmId, status: "ACTIVE" },
      select: { id: true },
    });
  }

  createTask(farmId: string, body: CreateTaskInput) {
    return getPrisma().task.create({
      data: {
        farmId,
        pondId: body.pondId,
        titleBn: body.titleBn,
        assigneeMemberId: body.assigneeMemberId,
        dueDate: new Date(body.dueDate),
        notesBn: body.notesBn,
      },
    });
  }

  findById(taskId: string) {
    return getPrisma().task.findUnique({ where: { id: taskId } });
  }

  markCompleted(taskId: string, userId: string) {
    return getPrisma().task.update({
      where: { id: taskId },
      data: {
        completed: true,
        completedAt: new Date(),
        completedByUserId: userId,
      },
    });
  }
}

export const tasksRepository = new TasksRepository();
