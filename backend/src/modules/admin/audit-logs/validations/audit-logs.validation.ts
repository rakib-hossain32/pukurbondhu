import { z } from "zod";

export const ListAuditLogsQuerySchema = z.object({
  action: z.string().trim().max(120).default(""),
  targetType: z.string().trim().max(80).default(""),
  result: z.enum(["SUCCESS", "DENIED", "FAILURE"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type ListAuditLogsQuery = z.infer<typeof ListAuditLogsQuerySchema>;
