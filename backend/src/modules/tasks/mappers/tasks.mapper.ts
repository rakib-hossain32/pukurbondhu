import type { Task } from "../../../../generated/prisma/client.js";
import type { TaskDto } from "../dto/tasks.dto.js";

export function toTaskDto(task: Task): TaskDto {
  return {
    id: task.id,
    farmId: task.farmId,
    pondId: task.pondId,
    titleBn: task.titleBn,
    assigneeMemberId: task.assigneeMemberId,
    dueDate: task.dueDate,
    notesBn: task.notesBn,
    completed: task.completed,
    completedAt: task.completedAt,
    completedByUserId: task.completedByUserId,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}
