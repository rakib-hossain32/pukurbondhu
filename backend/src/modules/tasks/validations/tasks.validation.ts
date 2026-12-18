import { z } from "zod";

export const CreateTaskSchema = z.object({
  pondId: z.string().uuid().optional(),
  titleBn: z.string().min(2).max(160),
  assigneeMemberId: z.string().uuid().optional(),
  dueDate: z.string().date(),
  notesBn: z.string().max(400).default(""),
});

export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;
