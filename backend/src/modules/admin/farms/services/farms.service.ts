import { NotFoundError } from "../../../../common/errors/app-error.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import type {
  AdminFarmListItemDto,
  AdminSupportInspectFarmDto,
} from "../dto/farms.dto.js";
import {
  adminFarmsRepository,
  type AdminFarmsRepository,
} from "../repositories/farms.repository.js";
import type {
  CreateSupportGrantInput,
  ListAdminFarmsQuery,
} from "../validations/farms.validation.js";

export class AdminFarmsService {
  constructor(
    private readonly repo: AdminFarmsRepository = adminFarmsRepository
  ) {}

  async listFarms(query: ListAdminFarmsQuery): Promise<{
    farms: AdminFarmListItemDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, farms } = await this.repo.searchFarms(query);
    return { farms, total, page: query.page, pageSize: query.pageSize };
  }

  async grantSupportAccess(
    farmId: string,
    body: CreateSupportGrantInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    const [farm, targetAdmin, ticket] = await Promise.all([
      this.repo.findFarmById(farmId),
      this.repo.findAdminById(body.targetAdminId),
      body.ticketId ? this.repo.findTicketById(body.ticketId) : Promise.resolve(null),
    ]);

    if (!farm) {
      throw new NotFoundError("Farm not found.");
    }
    if (!targetAdmin || targetAdmin.status !== "ACTIVE") {
      throw new NotFoundError("Target administrator account not found or inactive.");
    }
    if (body.ticketId && !ticket) {
      throw new NotFoundError("Referenced support ticket not found.");
    }

    const expiresAt = new Date(Date.now() + body.durationMinutes * 60 * 1000);
    const grant = await this.repo.createSupportAccessGrant({
      adminId: body.targetAdminId,
      farmId,
      ticketId: body.ticketId,
      reason: body.reason,
      grantedByAdminId: actor.id,
      expiresAt,
    });

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "SUPPORT_ACCESS_GRANTED",
      targetType: "farm",
      targetId: farmId,
      reason: body.reason,
      requestId: context.requestId,
      ip: context.ip,
      after: {
        targetAdminId: body.targetAdminId,
        expiresAt: expiresAt.toISOString(),
      },
    });

    return grant;
  }

  async getSupportInspectFarm(
    farmId: string
  ): Promise<AdminSupportInspectFarmDto> {
    const farm = await this.repo.findFarmSupportInspectView(farmId);
    if (!farm) {
      throw new NotFoundError("Farm not found.");
    }
    return farm;
  }
}

export const adminFarmsService = new AdminFarmsService();
