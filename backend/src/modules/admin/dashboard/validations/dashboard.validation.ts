import { z } from "zod";
import { env } from "../../../../config/env.js";
import { ValidationError } from "../../../../common/errors/app-error.js";
import { isValidIanaTimeZone } from "../../../../common/validation/timezone.js";

export const DASHBOARD_DEFAULT_DAYS = 30;
export const DASHBOARD_MAX_WINDOW_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

// Query parsing stays intentionally lenient for `days` to preserve the existing
// dashboard contract; timezone and explicit from/to values are validated in
// resolveDateWindow so the API never silently falls back to UTC.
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
  const daysNum = Number(query.days ?? DASHBOARD_DEFAULT_DAYS);
  const days =
    Number.isFinite(daysNum) &&
    daysNum >= 1 &&
    daysNum <= DASHBOARD_MAX_WINDOW_DAYS
      ? Math.floor(daysNum)
      : DASHBOARD_DEFAULT_DAYS;

  const timezone =
    typeof query.tz === "string" && query.tz.trim()
      ? query.tz.trim()
      : env.appTimezone;
  if (!isValidIanaTimeZone(timezone)) {
    throw new ValidationError("Invalid dashboard query parameters.", {
      tz: "tz must be a valid IANA timezone identifier.",
    });
  }

  let to = new Date();
  if (query.to !== undefined && query.to !== "") {
    if (typeof query.to !== "string" || Number.isNaN(Date.parse(query.to))) {
      throw new ValidationError("Invalid dashboard query parameters.", {
        to: "to must be a valid ISO-8601 date-time string.",
      });
    }
    to = new Date(query.to);
  }

  let from: Date;
  if (query.from !== undefined && query.from !== "") {
    if (
      typeof query.from !== "string" ||
      Number.isNaN(Date.parse(query.from))
    ) {
      throw new ValidationError("Invalid dashboard query parameters.", {
        from: "from must be a valid ISO-8601 date-time string.",
      });
    }
    from = new Date(query.from);
  } else {
    from = new Date(to.getTime() - days * DAY_MS);
  }

  if (from.getTime() > to.getTime()) {
    throw new ValidationError("Invalid dashboard query parameters.", {
      from: "from must be earlier than or equal to to.",
    });
  }

  if (to.getTime() - from.getTime() > DASHBOARD_MAX_WINDOW_DAYS * DAY_MS) {
    throw new ValidationError("Invalid dashboard query parameters.", {
      from: `Date range must not exceed ${DASHBOARD_MAX_WINDOW_DAYS} days.`,
    });
  }

  return { days, from, to, timezone };
}

export function resolveRecentActivitiesLimit(
  query: Record<string, unknown>
): number {
  return Math.min(50, Math.max(1, Number(query.limit ?? 10) || 10));
}
