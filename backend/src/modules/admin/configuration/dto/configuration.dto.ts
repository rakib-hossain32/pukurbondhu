export interface AdminFeatureFlagDto {
  id: string;
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  rolloutPercent: number;
  targetEnv: string;
  updatedByAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminAppConfigurationDto {
  id: string;
  key: string;
  category: string;
  valueJson: unknown;
  description: string;
  minAndroidVersion: string;
  updatedByAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
