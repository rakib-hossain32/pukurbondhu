import type { AdminRoleCode, FarmRole } from "../../generated/prisma/client.js";

export type AuthenticatedMobileUser = {
  id: string;
  phone: string;
  displayNameBn: string;
  displayNameEn: string;
  locale: string;
  sessionId: string;
};

export type FarmAuthContext = {
  farmId: string;
  role: FarmRole;
  memberId: string | null;
  assignedPondIds: string[] | null;
};

export type AuthenticatedAdminUser = {
  id: string;
  email: string;
  displayName: string;
  roleId: string;
  roleCode: AdminRoleCode;
  requiresMfa: boolean;
  mfaVerified: boolean;
  mfaVerifiedAt: Date | null;
  stepUpVerifiedAt: Date | null;
  sessionId: string;
  permissions: Set<string>;
};

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      validatedParams?: Record<string, unknown>;
      validatedQuery?: Record<string, unknown>;
      mobileUser?: AuthenticatedMobileUser;
      farmContext?: FarmAuthContext;
      adminUser?: AuthenticatedAdminUser;
    }
  }
}

export {};
