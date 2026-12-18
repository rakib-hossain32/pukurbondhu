import type { Prisma } from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";

export interface FeatureFlagWriteData {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  rolloutPercent: number;
  targetEnv: string;
  updatedByAdminId: string;
}

export interface AppConfigurationWriteData {
  key: string;
  category: string;
  valueJson: Prisma.InputJsonValue;
  description: string;
  minAndroidVersion: string;
  updatedByAdminId: string;
}

export class AdminConfigurationRepository {
  findFeatureFlags() {
    return getPrisma().featureFlag.findMany({ orderBy: { key: "asc" } });
  }

  findFeatureFlagByKey(key: string) {
    return getPrisma().featureFlag.findUnique({ where: { key } });
  }

  upsertFeatureFlag(data: FeatureFlagWriteData) {
    const { key, ...rest } = data;
    return getPrisma().featureFlag.upsert({
      where: { key },
      update: rest,
      create: { key, ...rest },
    });
  }

  findConfigurations() {
    return getPrisma().appConfiguration.findMany({
      orderBy: { key: "asc" },
    });
  }

  findConfigurationByKey(key: string) {
    return getPrisma().appConfiguration.findUnique({ where: { key } });
  }

  upsertConfiguration(data: AppConfigurationWriteData) {
    const { key, ...rest } = data;
    return getPrisma().appConfiguration.upsert({
      where: { key },
      update: rest,
      create: { key, ...rest },
    });
  }
}

export const adminConfigurationRepository =
  new AdminConfigurationRepository();
