import { z } from "zod";

/**
 * Shared pagination query schema and response contracts across Mobile and Admin APIs.
 */
export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQueryDto = z.infer<typeof PaginationQuerySchema>;

export interface PaginationMetaDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiErrorResponseDto {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
  details?: unknown;
  requestId: string;
}

export function buildPaginationMeta(
  page: number,
  limit: number,
  total: number
): PaginationMetaDto {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
