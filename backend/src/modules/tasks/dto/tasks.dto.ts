export interface TaskDto {
  id: string;
  farmId: string;
  pondId: string | null;
  titleBn: string;
  assigneeMemberId: string | null;
  dueDate: Date;
  notesBn: string;
  completed: boolean;
  completedAt: Date | null;
  completedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
