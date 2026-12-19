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
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findFeatureFlags() {
    return getPrisma().featureFlag.findMany({ orderBy: { key: "asc" } });
  }

  findFeatureFlagByKey(key: string) {
    return getPrisma().featureFlag.findUnique({ where: { key } });
  }

  findFeatureFlagByKeyTx(tx: Prisma.TransactionClient, key: string) {
    return tx.featureFlag.findUnique({ where: { key } });
  }

  upsertFeatureFlag(data: FeatureFlagWriteData) {
    const { key, ...rest } = data;
    return getPrisma().featureFlag.upsert({
      where: { key },
      update: rest,
      create: { key, ...rest },
    });
  }

  upsertFeatureFlagTx(
    tx: Prisma.TransactionClient,
    data: FeatureFlagWriteData
  ) {
    const { key, ...rest } = data;
    return tx.featureFlag.upsert({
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

  findConfigurationByKeyTx(tx: Prisma.TransactionClient, key: string) {
    return tx.appConfiguration.findUnique({ where: { key } });
  }

  upsertConfiguration(data: AppConfigurationWriteData) {
    const { key, ...rest } = data;
    return getPrisma().appConfiguration.upsert({
      where: { key },
      update: rest,
      create: { key, ...rest },
    });
  }

  upsertConfigurationTx(
    tx: Prisma.TransactionClient,
    data: AppConfigurationWriteData
  ) {
    const { key, ...rest } = data;
    return tx.appConfiguration.upsert({
      where: { key },
      update: rest,
      create: { key, ...rest },
    });
  }
}

export const adminConfigurationRepository =
  new AdminConfigurationRepository();
