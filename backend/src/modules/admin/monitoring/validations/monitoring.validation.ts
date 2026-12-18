import { z } from "zod";

function normalizeWindowHours(value: unknown): number {
  const raw = Number(value ?? 24) || 24;
  return Math.min(168, Math.max(1, raw));
}

export const MonitoringOverviewQuerySchema = z.object({
  hours: z.preprocess(normalizeWindowHours, z.number()),
});

export type MonitoringOverviewQuery = z.infer<
  typeof MonitoringOverviewQuerySchema
>;
