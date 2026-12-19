import type { DashboardWindowDto } from "../dto/dashboard.dto.js";
import type { DashboardDateWindow } from "../validations/dashboard.validation.js";

export function toDashboardWindowDto(
  window: DashboardDateWindow
): DashboardWindowDto {
  return {
    from: window.from.toISOString(),
    to: window.to.toISOString(),
    days: window.days,
    timezone: window.timezone,
  };
}

export function toLocalDateKey(date: Date, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
