import { z } from "zod";

export const UpsertFeatureFlagSchema = z.object({
  key: z.string().min(2).max(80),
  name: z.string().min(2).max(120),
  description: z.string().max(300).default(""),
  enabled: z.boolean(),
  rolloutPercent: z.number().int().min(0).max(100).default(100),
  targetEnv: z.string().max(40).default("production"),
  reason: z.string().min(4).max(300),
});

export const UpsertConfigSchema = z.object({
  key: z.string().min(2).max(80),
  category: z.string().max(60).default("GENERAL"),
  valueJson: z.record(z.string(), z.unknown()),
  description: z.string().max(300).default(""),
  minAndroidVersion: z.string().max(30).default("1.0.0"),
  reason: z.string().min(4).max(300),
});

export type UpsertFeatureFlagInput = z.infer<typeof UpsertFeatureFlagSchema>;
export type UpsertConfigInput = z.infer<typeof UpsertConfigSchema>;
