import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import type { StaffSecurityEventDto } from "../dto/staff.dto.js";
import { toStaffSecurityEventDto } from "../mappers/staff.mapper.js";
import {
  adminStaffSecurityEventsRepository,
  type AdminStaffSecurityEventsRepository,
} from "../repositories/staff-security-events.repository.js";
import type { ListSecurityEventsQuery } from "../validations/staff.validation.js";

export class AdminStaffSecurityEventsService {
  constructor(
    private readonly repo: AdminStaffSecurityEventsRepository = adminStaffSecurityEventsRepository
  ) {}

  async listSecurityEvents(
    query: ListSecurityEventsQuery,
    actor: AuthenticatedAdminUser
  ): Promise<{
    events: StaffSecurityEventDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, events } = await this.repo.searchSecurityEvents(query);
    const includeDetails = actor.permissions.has("platform.audit.details.read");
    return {
      events: events.map((event) =>
        toStaffSecurityEventDto(event, { includeDetails })
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}

export const adminStaffSecurityEventsService =
  new AdminStaffSecurityEventsService();
