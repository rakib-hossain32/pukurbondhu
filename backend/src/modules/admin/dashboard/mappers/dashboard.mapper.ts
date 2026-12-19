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
