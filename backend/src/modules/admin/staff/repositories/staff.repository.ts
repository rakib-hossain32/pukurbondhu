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

  findStaffDetailById(adminId: string) {
    return getPrisma().adminAccount.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        email: true,
        displayName: true,
        status: true,
        lastLoginAt: true,
        lockedUntil: true,
        createdAt: true,
        updatedAt: true,
        role: {
          select: {
            code: true,
            name: true,
            requiresMfa: true,
            permissions: {
              select: { permission: { select: { code: true } } },
            },
          },
        },
        mfa: { select: { isEnabled: true, verifiedAt: true } },
      },
    });
  }

  countActiveSessions(adminId: string, now = new Date()) {
    return getPrisma().adminSession.count({
      where: {
        adminId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
    });
  }

  findAllRolesWithPermissions() {
    return getPrisma().adminRole.findMany({
      include: { permissions: { include: { permission: true } } },
      orderBy: { code: "asc" },
    });
  }

  findAllPermissions() {
    return getPrisma().adminPermission.findMany({
      orderBy: [{ module: "asc" }, { code: "asc" }],
    });
  }

  findRoleByCode(code: AdminRoleCode) {
    return getPrisma().adminRole.findUnique({
      where: { code },
      include: { permissions: { include: { permission: true } } },
    });
  }

  findRoleByCodeTx(tx: Prisma.TransactionClient, code: AdminRoleCode) {
    return tx.adminRole.findUnique({
      where: { code },
      include: { permissions: { include: { permission: true } } },
    });
  }

  async lockRoleByCodeTx(tx: Prisma.TransactionClient, code: AdminRoleCode) {
    await tx.$queryRaw`
      SELECT "id" FROM "admin_roles"
      WHERE "code"::text = ${code}
      FOR UPDATE
    `;
  }

  findPermissionsByCodesTx(
    tx: Prisma.TransactionClient,
    codes: readonly string[]
  ) {
    if (codes.length === 0) {
      return Promise.resolve([]);
    }
    return tx.adminPermission.findMany({
      where: { code: { in: [...codes] } },
    });
  }

  findStaffByIdWithRole(adminId: string) {
    return getPrisma().adminAccount.findUnique({
      where: { id: adminId },
      include: { role: true },
    });
  }

  async findStaffByIdWithRoleForUpdateTx(
    tx: Prisma.TransactionClient,
    adminId: string
  ) {
    await tx.$queryRaw`
      SELECT "id" FROM "admin_accounts"
      WHERE "id" = ${adminId}::uuid
      FOR UPDATE
    `;
    return tx.adminAccount.findUnique({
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

  createStaffAccountTx(
    tx: Prisma.TransactionClient,
    data: {
      email: string;
      displayName: string;
      passwordHash: string;
      roleId: string;
    }
  ) {
    return tx.adminAccount.create({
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
      data: {
        status,
        ...(status === AdminAccountStatus.ACTIVE
          ? { lockedUntil: null, failedLoginAttempts: 0 }
          : {}),
      },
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

  async lockActiveSuperAdminsTx(tx: Prisma.TransactionClient) {
    await tx.$queryRaw`
      SELECT "id" FROM "admin_accounts"
      WHERE "roleId" = (
        SELECT "id" FROM "admin_roles" WHERE "code"::text = 'SUPER_ADMIN'
      )
      AND "status" = 'ACTIVE'
      FOR UPDATE
    `;
  }

  countActiveSuperAdminsTx(tx: Prisma.TransactionClient) {
    return tx.adminAccount.count({
      where: {
        status: AdminAccountStatus.ACTIVE,
        role: { is: { code: AdminRoleCode.SUPER_ADMIN } },
      },
    });
  }

  async replaceRolePermissionsTx(
    tx: Prisma.TransactionClient,
    roleId: string,
    permissionIds: readonly string[]
  ) {
    await tx.adminRolePermission.deleteMany({ where: { roleId } });
    if (permissionIds.length > 0) {
      await tx.adminRolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId, permissionId })),
        skipDuplicates: true,
      });
    }
  }

  findAdminIdsByRoleIdTx(tx: Prisma.TransactionClient, roleId: string) {
    return tx.adminAccount.findMany({
      where: { roleId },
      select: { id: true },
    });
  }

  revokeSessionsForAdminsTx(
    tx: Prisma.TransactionClient,
    adminIds: readonly string[],
    revocationReason: string
  ) {
    if (adminIds.length === 0) {
      return Promise.resolve({ count: 0 });
    }
    return tx.adminSession.updateMany({
      where: { adminId: { in: [...adminIds] }, revokedAt: null },
      data: { revokedAt: new Date(), revocationReason },
    });
  }
}

export const adminStaffRepository = new AdminStaffRepository();
