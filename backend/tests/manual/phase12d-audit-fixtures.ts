import type { TestHarness } from "../helpers/test-harness.js";
import { api, objectOf, stringOf } from "./phase12d-audit-helpers.js";

export type RoleCode =
  | "SUPER_ADMIN"
  | "OPERATIONS_ADMIN"
  | "FINANCE_ADMIN"
  | "SUPPORT_AGENT"
  | "CONTENT_MANAGER";

export const ALL_ROLES: readonly RoleCode[] = [
  "SUPER_ADMIN",
  "OPERATIONS_ADMIN",
  "FINANCE_ADMIN",
  "SUPPORT_AGENT",
  "CONTENT_MANAGER",
];

export type AdminActor = Awaited<
  ReturnType<TestHarness["createAndAuthenticateAdmin"]>
> & { password: string };

export type FiveAdmins = Record<RoleCode, AdminActor>;

export type MobileFarmer = {
  userId: string;
  phone: string;
  accessToken: string;
  refreshToken: string;
  farmId: string;
  pondId: string | null;
};

export function fixturePassword(role: RoleCode, prefix: string): string {
  return `${prefix}${role}Pass123!`;
}

export async function createFiveAdmins(
  h: TestHarness,
  prefix: string
): Promise<FiveAdmins> {
  const result = {} as FiveAdmins;
  for (const role of ALL_ROLES) {
    const password = fixturePassword(role, prefix);
    const actor = await h.createAndAuthenticateAdmin({
      email: `${prefix.toLowerCase()}-${role.toLowerCase()}@pukurbondhu.test`,
      displayName: `${prefix} ${role}`,
      password,
      roleCode: role,
    });
    result[role] = { ...actor, password };
  }
  return result;
}

export async function createFarmerWithFarm(
  h: TestHarness,
  params: {
    phone: string;
    displayNameEn: string;
    farmNameEn: string;
    districtBn: string;
    upazilaBn: string;
    withPond?: boolean;
  }
): Promise<MobileFarmer> {
  const mobile = await h.loginMobileUser({
    phone: params.phone,
    displayNameBn: `${params.displayNameEn} BN`,
    displayNameEn: params.displayNameEn,
    deviceId: `phase12d-${params.phone}`,
  });

  const farmRes = await api(h.app, "POST", "/api/v1/farms", {
    token: mobile.accessToken,
    body: {
      nameBn: `${params.farmNameEn} BN`,
      nameEn: params.farmNameEn,
      districtBn: params.districtBn,
      upazilaBn: params.upazilaBn,
    },
  });
  const farmId = stringOf(objectOf(objectOf(farmRes.body).farm).id);
  if (farmRes.status !== 201 || !farmId) {
    throw new Error(
      `Failed to create fixture farm for ${params.phone}: ${farmRes.status} ${JSON.stringify(farmRes.body)}`
    );
  }

  let pondId: string | null = null;
  if (params.withPond !== false) {
    const pondRes = await api(h.app, "POST", `/api/v1/farms/${farmId}/ponds`, {
      token: mobile.accessToken,
      body: {
        nameBn: "Fixture Pond BN",
        nameEn: `${params.farmNameEn} Pond`,
        areaValue: 25,
        areaUnit: "DECIMAL",
      },
    });
    pondId = stringOf(objectOf(objectOf(pondRes.body).pond).id);
    if (pondRes.status !== 201 || !pondId) {
      throw new Error(
        `Failed to create fixture pond: ${pondRes.status} ${JSON.stringify(pondRes.body)}`
      );
    }
  }

  return {
    userId: mobile.user.id,
    phone: params.phone,
    accessToken: mobile.accessToken,
    refreshToken: mobile.refreshToken,
    farmId,
    pondId,
  };
}

export async function createMobileUserOnly(
  h: TestHarness,
  params: { phone: string; displayNameEn: string }
): Promise<{ userId: string; phone: string; accessToken: string; refreshToken: string }> {
  const mobile = await h.loginMobileUser({
    phone: params.phone,
    displayNameBn: `${params.displayNameEn} BN`,
    displayNameEn: params.displayNameEn,
    deviceId: `phase12d-${params.phone}`,
  });
  return {
    userId: mobile.user.id,
    phone: params.phone,
    accessToken: mobile.accessToken,
    refreshToken: mobile.refreshToken,
  };
}
