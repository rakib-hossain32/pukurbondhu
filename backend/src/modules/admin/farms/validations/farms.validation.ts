import { z } from "zod";

export const ListAdminFarmsQuerySchema = z.object({
  q: z.string().trim().max(120).default(""),
  district: z.string().trim().max(80).default(""),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export const CreateSupportGrantSchema = z.object({
  targetAdminId: z.string().uuid(),
  ticketId: z.string().uuid().optional(),
  durationMinutes: z.number().int().min(15).max(240).default(60),
  reason: z.string().min(8).max(300),
});

export type ListAdminFarmsQuery = z.infer<typeof ListAdminFarmsQuerySchema>;
export type CreateSupportGrantInput = z.infer<typeof CreateSupportGrantSchema>;
