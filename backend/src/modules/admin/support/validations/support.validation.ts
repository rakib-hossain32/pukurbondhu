import { z } from "zod";

export const ListSupportTicketsQuerySchema = z.object({
  status: z
    .enum(["OPEN", "WAITING", "IN_PROGRESS", "SNOOZED", "RESOLVED", "CLOSED"])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export const CreateTicketSchema = z.object({
  userId: z.string().uuid().optional(),
  farmId: z.string().uuid().optional(),
  subject: z.string().min(4).max(200),
  category: z.string().max(60).default("GENERAL"),
  channel: z.enum(["APP_CHAT", "EMAIL", "PHONE"]).default("APP_CHAT"),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  initialMessage: z.string().min(1).max(2000),
});

export const UpdateTicketSchema = z
  .object({
    assignedAdminId: z.string().uuid().nullable().optional(),
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
    status: z
      .enum(["OPEN", "WAITING", "IN_PROGRESS", "SNOOZED", "RESOLVED", "CLOSED"])
      .optional(),
    csatScore: z.number().int().min(1).max(5).optional(),
    reason: z.string().min(4).max(300),
  })
  .refine(
    (body) =>
      body.assignedAdminId !== undefined ||
      body.priority !== undefined ||
      body.status !== undefined ||
      body.csatScore !== undefined,
    { message: "At least one ticket field must be provided.", path: ["body"] }
  );

export const ReplyTicketSchema = z.object({
  body: z.string().min(1).max(2000),
  isInternalNote: z.boolean().default(false),
});

export type ListSupportTicketsQuery = z.infer<
  typeof ListSupportTicketsQuerySchema
>;
export type CreateTicketInput = z.infer<typeof CreateTicketSchema>;
export type UpdateTicketInput = z.infer<typeof UpdateTicketSchema>;
export type ReplyTicketInput = z.infer<typeof ReplyTicketSchema>;
