import { FarmRole, SubscriptionPlan } from "../../../../../generated/prisma/client.js";
import { sha256Hex } from "../../../../common/security/crypto.js";

export interface CampaignAudienceCriteria {
  targetRole: string;
  targetDistrict: string | null;
  targetPlan: string | null;
}

export interface CampaignAudienceUser {
  id: string;
  activeRole: string;
}

export function normalizeCampaignAudience(input: {
  targetRole?: string | null;
  targetDistrict?: string | null;
  targetPlan?: string | null;
}): CampaignAudienceCriteria {
  const normalizedRole = input.targetRole?.trim().toUpperCase() ?? "";
  const normalizedDistrict = input.targetDistrict?.trim() ?? "";
  const normalizedPlan = input.targetPlan?.trim().toUpperCase() ?? "";

  return {
    targetRole: normalizedRole || "ALL",
    targetDistrict: normalizedDistrict || null,
    targetPlan: normalizedPlan || null,
  };
}

export function isKnownFarmRole(value: string): boolean {
  return (Object.values(FarmRole) as string[]).includes(value);
}

export function isKnownSubscriptionPlan(value: string): boolean {
  return (Object.values(SubscriptionPlan) as string[]).includes(value);
}

export function buildAudienceHash(
  criteria: CampaignAudienceCriteria,
  users: readonly CampaignAudienceUser[]
): string {
  const userIds = Array.from(new Set(users.map((user) => user.id))).sort();
  return sha256Hex({
    version: 1,
    criteria,
    userIds,
  });
}

export function buildAudienceBreakdown(
  users: readonly CampaignAudienceUser[]
): Record<string, number> {
  const breakdown: Record<string, number> = {};
  for (const user of users) {
    breakdown[user.activeRole] = (breakdown[user.activeRole] ?? 0) + 1;
  }
  return breakdown;
}
