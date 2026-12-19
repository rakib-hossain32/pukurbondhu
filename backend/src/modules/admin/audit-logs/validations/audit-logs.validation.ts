import { z } from "zod";

export const ListAuditLogsQuerySchema = z
  .object({
    action: z.string().trim().max(120).default(""),
    targetType: z.string().trim().max(80).default(""),
    targetId: z.string().trim().max(120).default(""),
    adminId: z.string().uuid().optional(),
    requestId: z.string().trim().max(120).default(""),
    reason: z.string().trim().max(200).default(""),
    result: z.enum(["SUCCESS", "DENIED", "FAILURE"]).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .superRefine((query, ctx) => {
    if (query.from && query.to) {
      const from = new Date(query.from).getTime();
      const to = new Date(query.to).getTime();
      if (Number.isFinite(from) && Number.isFinite(to) && from > to) {
        ctx.addIssue({
          code: "custom",
          path: ["to"],
          message: "The 'to' timestamp must be greater than or equal to 'from'.",
        });
      }
    }
  });

export type ListAuditLogsQuery = z.infer<typeof ListAuditLogsQuerySchema>;
