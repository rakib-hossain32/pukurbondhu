import { AuditResult } from "../../../../../generated/prisma/client.js";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../../../../common/errors/app-error.js";
import {
  decryptMfaSecret,
  encryptMfaSecret,
  generateRandomToken,
  generateTotpEnrollment,
  hashIpAddress,
  hashOpaqueToken,
  signAdminToken,
  verifyAdminToken,
  verifyPassword,
  verifyTotpCode,
} from "../../../../common/security/crypto.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../audit-logs/audit-writer.js";
import type { AdminSessionSummaryDto } from "../dto/admin-auth.dto.js";
import {
  toAdminSessionSummaryDto,
  toSanitizedAdminProfileDto,
} from "../mappers/admin-auth.mapper.js";
import {
  adminAuthRepository,
  type AdminAuthRepository,
} from "../repositories/admin-auth.repository.js";
import type {
  AdminLoginInput,
  MfaVerifyInput,
} from "../validations/admin-auth.validation.js";

export class AdminAuthService {
  constructor(
    private readonly repo: AdminAuthRepository = adminAuthRepository
  ) {}

  private async extractChallengeClaims(authHeader?: string) {
    if (!authHeader?.startsWith("Bearer ")) {
      throw new UnauthorizedError("Admin MFA token required.");
    }
    const token = authHeader.slice(7).trim();
    return verifyAdminToken(token).catch(() => {
      throw new UnauthorizedError("Invalid or expired MFA token.");
    });
  }

  async login(
    input: AdminLoginInput,
    context: { requestId: string; ip?: string; userAgent?: string }
  ) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const admin = await this.repo.findAdminByEmailWithRoleAndMfa(normalizedEmail);

    if (!admin) {
      await writeAdminAuditLog({
        adminId: null,
        action: "ADMIN_LOGIN_FAILED",
        targetType: "admin_account",
        targetId: normalizedEmail,
        reason: "Unknown email login attempt",
        requestId: context.requestId,
        ip: context.ip,
        result: AuditResult.FAILURE,
      });
      throw new UnauthorizedError(
        "Invalid administrator credentials.",
        "ADMIN_BAD_CREDENTIALS"
      );
    }

    if (admin.status !== "ACTIVE") {
      throw new ForbiddenError(
        "Administrator account is inactive.",
        "ADMIN_ACCOUNT_INACTIVE"
      );
    }

    if (admin.lockedUntil && admin.lockedUntil > new Date()) {
      throw new ForbiddenError(
        "Administrator account temporarily locked due to repeated failed attempts.",
        "ADMIN_LOCKED"
      );
    }

    const validPassword = verifyPassword(input.password, admin.passwordHash);
    if (!validPassword) {
      const nextAttempts = admin.failedLoginAttempts + 1;
      const lockedUntil =
        nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;

      await this.repo.recordFailedAttempt(admin.id, nextAttempts, lockedUntil);

      await writeAdminAuditLog({
        adminId: admin.id,
        action: lockedUntil ? "ADMIN_LOGIN_LOCKED" : "ADMIN_LOGIN_FAILED",
        targetType: "admin_account",
        targetId: admin.id,
        reason: "Password verification failed",
        requestId: context.requestId,
        ip: context.ip,
        result: AuditResult.FAILURE,
      });

      throw new UnauthorizedError(
        "Invalid administrator credentials.",
        "ADMIN_BAD_CREDENTIALS"
      );
    }

    await this.repo.resetFailedAttempts(admin.id);

    const mustCompleteMfa =
      admin.role.requiresMfa || Boolean(admin.mfa?.isEnabled);

    if (mustCompleteMfa) {
      const session = await this.repo.createSession({
        adminId: admin.id,
        tokenHash: hashOpaqueToken(generateRandomToken(32)),
        mfaVerified: false,
        ipHash: hashIpAddress(context.ip),
        userAgent: (context.userAgent ?? "").slice(0, 200),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      });

      const challengeToken = await signAdminToken({
        sub: admin.id,
        sessionId: session.id,
        roleCode: admin.role.code,
        mfaVerified: false,
        tokenType: "admin_mfa_challenge",
      });

      await writeAdminAuditLog({
        adminId: admin.id,
        action: "ADMIN_PASSWORD_VERIFIED_MFA_PENDING",
        targetType: "admin_session",
        targetId: session.id,
        reason: "MFA challenge issued",
        requestId: context.requestId,
        ip: context.ip,
      });

      return {
        requiresMfa: true as const,
        mfaEnrolled: Boolean(admin.mfa?.isEnabled),
        challengeToken,
        expiresInSeconds: 300,
      };
    }

    const session = await this.repo.createSession({
      adminId: admin.id,
      tokenHash: hashOpaqueToken(generateRandomToken(32)),
      mfaVerified: false,
      ipHash: hashIpAddress(context.ip),
      userAgent: (context.userAgent ?? "").slice(0, 200),
      expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000),
    });

    const accessToken = await signAdminToken(
      {
        sub: admin.id,
        sessionId: session.id,
        roleCode: admin.role.code,
        mfaVerified: false,
        tokenType: "admin_access",
      },
      "8h"
    );

    await this.repo.finalizePasswordLogin(
      session.id,
      admin.id,
      hashOpaqueToken(accessToken)
    );

    await writeAdminAuditLog({
      adminId: admin.id,
      action: "ADMIN_LOGIN_SUCCESS",
      targetType: "admin_session",
      targetId: session.id,
      reason: "Password authentication succeeded",
      requestId: context.requestId,
      ip: context.ip,
    });

    return {
      requiresMfa: false as const,
      accessToken,
      sessionId: session.id,
      admin: toSanitizedAdminProfileDto(admin),
    };
  }

  async enrollMfa(
    authHeader: string | undefined,
    context: { requestId: string; ip?: string }
  ) {
    const claims = await this.extractChallengeClaims(authHeader);
    const admin = await this.repo.findAdminByIdWithMfa(claims.sub);
    if (!admin) {
      throw new NotFoundError("Administrator account not found.");
    }

    if (admin.mfa?.isEnabled) {
      throw new ForbiddenError("MFA is already active for this administrator.");
    }

    const { secretBase32, otpauthUri } = generateTotpEnrollment(admin.email);
    const recoveryCodes = Array.from({ length: 4 }, () =>
      generateRandomToken(6).toUpperCase()
    );
    const recoveryCodeHashes = recoveryCodes.map((rc) => hashOpaqueToken(rc));

    await this.repo.upsertMfaEnrollment(
      admin.id,
      encryptMfaSecret(secretBase32),
      recoveryCodeHashes
    );

    await writeAdminAuditLog({
      adminId: admin.id,
      action: "ADMIN_MFA_ENROLL_STARTED",
      targetType: "admin_mfa",
      targetId: admin.id,
      reason: "Administrator initiated TOTP MFA enrollment",
      requestId: context.requestId,
      ip: context.ip,
    });

    return { otpauthUri, secretBase32, recoveryCodes };
  }

  async verifyMfa(
    authHeader: string | undefined,
    input: MfaVerifyInput,
    context: { requestId: string; ip?: string }
  ) {
    const claims = await this.extractChallengeClaims(authHeader);
    const session = await this.repo.findSessionWithAdminAndMfa(claims.sessionId);

    if (
      !session ||
      session.adminId !== claims.sub ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date()
    ) {
      throw new UnauthorizedError("MFA challenge session is invalid or expired.");
    }

    const mfa = session.admin.mfa;
    if (!mfa) {
      throw new ForbiddenError("MFA enrollment must be initialized first.");
    }

    const secret = decryptMfaSecret(mfa.secretEncrypted);
    const totpValid = verifyTotpCode(secret, input.code);
    const recoveryHash = hashOpaqueToken(input.code.trim().toUpperCase());
    const recoveryIdx = mfa.recoveryCodeHashes.indexOf(recoveryHash);
    const recoveryValid = recoveryIdx !== -1;

    if (!totpValid && !recoveryValid) {
      await writeAdminAuditLog({
        adminId: session.admin.id,
        action: "ADMIN_MFA_FAILED",
        targetType: "admin_session",
        targetId: session.id,
        reason: "Invalid TOTP or recovery code submitted",
        requestId: context.requestId,
        ip: context.ip,
        result: AuditResult.FAILURE,
      });
      throw new UnauthorizedError(
        "Invalid MFA verification code.",
        "MFA_INVALID_CODE"
      );
    }

    const nextAccessToken = await signAdminToken(
      {
        sub: session.admin.id,
        sessionId: session.id,
        roleCode: session.admin.role.code,
        mfaVerified: true,
        tokenType: "admin_access",
      },
      "8h"
    );

    await this.repo.withTransaction(async (tx) => {
      const remainingRecovery = recoveryValid
        ? mfa.recoveryCodeHashes.filter((_, i) => i !== recoveryIdx)
        : mfa.recoveryCodeHashes;

      await this.repo.enableMfaTx(tx, {
        mfaId: mfa.id,
        verifiedAt: mfa.verifiedAt ?? new Date(),
        recoveryCodeHashes: remainingRecovery,
      });

      await this.repo.activateMfaSessionTx(tx, {
        sessionId: session.id,
        tokenHash: hashOpaqueToken(nextAccessToken),
        expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000),
      });

      await this.repo.touchLastLoginTx(tx, session.admin.id);
    });

    await writeAdminAuditLog({
      adminId: session.admin.id,
      action: "ADMIN_MFA_VERIFIED",
      targetType: "admin_session",
      targetId: session.id,
      reason: recoveryValid
        ? "Admin verified MFA using single-use recovery code"
        : "Admin verified TOTP MFA",
      requestId: context.requestId,
      ip: context.ip,
    });

    return {
      accessToken: nextAccessToken,
      sessionId: session.id,
      admin: toSanitizedAdminProfileDto(session.admin),
    };
  }

  async listSessions(adminId: string): Promise<AdminSessionSummaryDto[]> {
    const sessions = await this.repo.findSessionsByAdminId(adminId);
    return sessions.map(toAdminSessionSummaryDto);
  }

  async logout(
    admin: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<void> {
    await this.repo.revokeSession(admin.sessionId, "Administrator logout");
    await writeAdminAuditLog({
      adminId: admin.id,
      action: "ADMIN_LOGOUT",
      targetType: "admin_session",
      targetId: admin.sessionId,
      reason: "Administrator logged out",
      requestId: context.requestId,
      ip: context.ip,
    });
  }

  async revokeSession(
    targetSessionId: string,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<void> {
    const existing = await this.repo.findSessionById(targetSessionId);
    if (!existing) {
      throw new NotFoundError("Admin session not found.");
    }

    if (
      existing.adminId !== actor.id &&
      !actor.permissions.has("admin.staff.manage")
    ) {
      throw new ForbiddenError("Cannot revoke another administrator's session.");
    }

    await this.repo.revokeSession(
      targetSessionId,
      `Revoked by ${actor.email}`
    );

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "ADMIN_SESSION_REVOKED",
      targetType: "admin_session",
      targetId: targetSessionId,
      reason: "Explicit session revocation",
      requestId: context.requestId,
      ip: context.ip,
    });
  }
}

export const adminAuthService = new AdminAuthService();
