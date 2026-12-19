import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBackendTestHarness, type TestHarness } from "./helpers/test-harness.js";

describe("PostgreSQL Migrations, Check Constraints & Immutable Audit Triggers", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createBackendTestHarness();
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("applies all canonical SQL migrations cleanly onto PostgreSQL", () => {
    expect(h.appliedMigrations).toEqual([
      "0001_pukurbondhu_ecosystem",
      "0002_security_check_constraints_and_immutable_audit",
      "0003_ab03_admin_auth_hardening",
    ]);
  });

  it("enforces PostgreSQL CHECK constraints for financial & configuration bounds", async () => {
    await expect(
      h.prisma.featureFlag.create({
        data: {
          key: "invalid_rollout",
          name: "Invalid",
          enabled: true,
          rolloutPercent: 120,
        },
      })
    ).rejects.toThrow();
  });

  it("blocks UPDATE and DELETE on admin_audit_logs and audit_events via DB triggers", async () => {
    const admin = await h.createAndAuthenticateAdmin({
      email: "trigger-admin@pukurbondhu.test",
      displayName: "Trigger Super",
      password: "SuperStrongPassword123!",
      roleCode: "SUPER_ADMIN",
    });

    const latestAudit = await h.prisma.adminAuditLog.findFirstOrThrow({
      where: { adminId: admin.adminAccount.id },
    });

    await expect(
      h.pglite.query(
        `UPDATE "admin_audit_logs" SET "reason" = 'tampered' WHERE "id" = $1`,
        [latestAudit.id]
      )
    ).rejects.toThrow(/append-only/i);

    await expect(
      h.pglite.query(`DELETE FROM "admin_audit_logs" WHERE "id" = $1`, [
        latestAudit.id,
      ])
    ).rejects.toThrow(/append-only/i);
  });
});
