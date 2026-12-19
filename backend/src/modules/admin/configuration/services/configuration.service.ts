import type { Prisma } from "../../../../../generated/prisma/client.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import type {
  AdminAppConfigurationDto,
  AdminFeatureFlagDto,
} from "../dto/configuration.dto.js";
import {
  toAdminAppConfigurationDto,
  toAdminFeatureFlagDto,
} from "../mappers/configuration.mapper.js";
import {
  adminConfigurationRepository,
  type AdminConfigurationRepository,
} from "../repositories/configuration.repository.js";
import type {
  UpsertConfigInput,
  UpsertFeatureFlagInput,
} from "../validations/configuration.validation.js";

export class AdminConfigurationService {
  constructor(
    private readonly repo: AdminConfigurationRepository = adminConfigurationRepository
  ) {}

  async listFlags(): Promise<AdminFeatureFlagDto[]> {
    const flags = await this.repo.findFeatureFlags();
    return flags.map(toAdminFeatureFlagDto);
  }

  async upsertFlag(
    body: UpsertFeatureFlagInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminFeatureFlagDto> {
    const { reason, ...flagData } = body;
    const existing = await this.repo.findFeatureFlagByKey(flagData.key);

    const flag = await this.repo.upsertFeatureFlag({
      ...flagData,
      updatedByAdminId: actor.id,
    });

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "FEATURE_FLAG_UPDATED",
      targetType: "feature_flag",
      targetId: flag.id,
      reason,
      requestId: context.requestId,
      ip: context.ip,
      before: existing
        ? { enabled: existing.enabled, rolloutPercent: existing.rolloutPercent }
        : undefined,
      after: { enabled: flag.enabled, rolloutPercent: flag.rolloutPercent },
    });

    return toAdminFeatureFlagDto(flag);
  }

  async listSettings(): Promise<AdminAppConfigurationDto[]> {
    const configs = await this.repo.findConfigurations();
    return configs.map(toAdminAppConfigurationDto);
  }

  async upsertSetting(
    body: UpsertConfigInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminAppConfigurationDto> {
    const { reason, valueJson, ...rest } = body;
    const existing = await this.repo.findConfigurationByKey(rest.key);

    const config = await this.repo.upsertConfiguration({
      ...rest,
      valueJson: valueJson as Prisma.InputJsonValue,
      updatedByAdminId: actor.id,
    });

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "APP_CONFIG_UPDATED",
      targetType: "app_configuration",
      targetId: config.id,
      reason,
      requestId: context.requestId,
      ip: context.ip,
      before: existing ? { valueJson: existing.valueJson } : undefined,
      after: { valueJson: config.valueJson },
    });

    return toAdminAppConfigurationDto(config);
  }
}

export const adminConfigurationService = new AdminConfigurationService();
