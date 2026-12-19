import { z } from "zod";
import { env } from "../../../../config/env.js";

// Query parsing stays intentionally lenient to preserve the existing dashboard contract.
export const DashboardWindowQuerySchema = z.record(z.string(), z.unknown());

export interface DashboardDateWindow {
  days: number;
  from: Date;
  to: Date;
  timezone: string;
}

export function resolveDateWindow(
  query: Record<string, unknown>
): DashboardDateWindow {
  const daysNum = Number(query.days ?? 30);
  const days =
    Number.isFinite(daysNum) && daysNum >= 1 && daysNum <= 365
      ? Math.floor(daysNum)
      : 30;
  const to =
    typeof query.to === "string" && !Number.isNaN(Date.parse(query.to))
      ? new Date(query.to)
      : new Date();
  const from =
    typeof query.from === "string" && !Number.isNaN(Date.parse(query.from))
      ? new Date(query.from)
      : new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  const timezone =
    typeof query.tz === "string" && query.tz.trim()
      ? query.tz.trim()
      : env.appTimezone;

  return { days, from, to, timezone };
}

export function resolveRecentActivitiesLimit(
  query: Record<string, unknown>
): number {
  return Math.min(50, Math.max(1, Number(query.limit ?? 10) || 10));
}
