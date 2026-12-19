import {
  AdminAccountStatus,
  AdminRoleCode,
  type Prisma,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";

export class AdminStaffRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findAllStaff() {
    return getPrisma().adminAccount.findMany({
      select: {
        id: true,
        email: true,
        displayName: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        role: { select: { code: true, name: true, requiresMfa: true } },
        mfa: { select: { isEnabled: true, verifiedAt: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  findAllRolesWithPermissions() {
    return getPrisma().adminRole.findMany({
      include: { permissions: { include: { permission: true } } },
      orderBy: { code: "asc" },
    });
  }

  findRoleByCode(code: AdminRoleCode) {
    return getPrisma().adminRole.findUnique({
      where: { code },
      include: { permissions: { include: { permission: true } } },
    });
  }

  findStaffByIdWithRole(adminId: string) {
    return getPrisma().adminAccount.findUnique({
      where: { id: adminId },
      include: { role: true },
    });
  }

  createStaffAccount(data: {
    email: string;
    displayName: string;
    passwordHash: string;
    roleId: string;
  }) {
    return getPrisma().adminAccount.create({
      data,
      select: {
        id: true,
        email: true,
        displayName: true,
        status: true,
        role: { select: { code: true, name: true } },
      },
    });
  }

  updateStaffRoleTx(tx: Prisma.TransactionClient, adminId: string, roleId: string) {
    return tx.adminAccount.update({
      where: { id: adminId },
      data: { roleId },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: { select: { code: true, name: true } },
      },
    });
  }

  updateStaffStatusTx(
    tx: Prisma.TransactionClient,
    adminId: string,
    status: AdminAccountStatus
  ) {
    return tx.adminAccount.update({
      where: { id: adminId },
      data: { status },
      select: { id: true, email: true, status: true },
    });
  }

  revokeActiveSessionsTx(
    tx: Prisma.TransactionClient,
    adminId: string,
    revocationReason: string
  ) {
    return tx.adminSession.updateMany({
      where: { adminId, revokedAt: null },
      data: { revokedAt: new Date(), revocationReason },
    });
  }
}

export const adminStaffRepository = new AdminStaffRepository();
