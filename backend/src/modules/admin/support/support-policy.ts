import type { SupportTicketStatus } from "../../../../generated/prisma/client.js";

export const SUPPORT_INSPECT_PERMISSION = "platform.support.inspect";

export const SUPPORT_GRANT_ACTIVE_TICKET_STATUSES: readonly SupportTicketStatus[] = [
  "OPEN",
  "WAITING",
  "IN_PROGRESS",
  "SNOOZED",
];

export const SUPPORT_TICKET_STATUS_TRANSITIONS: Record<
  SupportTicketStatus,
  readonly SupportTicketStatus[]
> = {
  OPEN: ["WAITING", "IN_PROGRESS", "SNOOZED", "RESOLVED", "CLOSED"],
  WAITING: ["OPEN", "IN_PROGRESS", "SNOOZED", "RESOLVED", "CLOSED"],
  IN_PROGRESS: ["OPEN", "WAITING", "SNOOZED", "RESOLVED", "CLOSED"],
  SNOOZED: ["OPEN", "WAITING", "IN_PROGRESS", "RESOLVED", "CLOSED"],
  RESOLVED: ["OPEN", "IN_PROGRESS", "CLOSED"],
  CLOSED: ["OPEN"],
};

export function isActiveSupportTicketStatus(
  status: SupportTicketStatus
): boolean {
  return SUPPORT_GRANT_ACTIVE_TICKET_STATUSES.includes(status);
}

export function isTerminalSupportTicketStatus(
  status: SupportTicketStatus
): boolean {
  return status === "RESOLVED" || status === "CLOSED";
}

export function isSupportTicketStatusTransitionAllowed(
  from: SupportTicketStatus,
  to: SupportTicketStatus
): boolean {
  return (
    from === to || SUPPORT_TICKET_STATUS_TRANSITIONS[from].includes(to)
  );
}
