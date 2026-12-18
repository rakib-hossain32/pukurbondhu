import type {
  AppConfiguration,
  FeatureFlag,
} from "../../../../../generated/prisma/client.js";
import type {
  AdminAppConfigurationDto,
  AdminFeatureFlagDto,
} from "../dto/configuration.dto.js";

export function toAdminFeatureFlagDto(flag: FeatureFlag): AdminFeatureFlagDto {
  return {
    id: flag.id,
    key: flag.key,
    name: flag.name,
    description: flag.description,
    enabled: flag.enabled,
    rolloutPercent: flag.rolloutPercent,
    targetEnv: flag.targetEnv,
    updatedByAdminId: flag.updatedByAdminId,
    createdAt: flag.createdAt,
    updatedAt: flag.updatedAt,
  };
}

export function toAdminAppConfigurationDto(
  config: AppConfiguration
): AdminAppConfigurationDto {
  return {
    id: config.id,
    key: config.key,
    category: config.category,
    valueJson: config.valueJson,
    description: config.description,
    minAndroidVersion: config.minAndroidVersion,
    updatedByAdminId: config.updatedByAdminId,
    createdAt: config.createdAt,
    updatedAt: config.updatedAt,
  };
}
