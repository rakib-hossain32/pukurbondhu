import {
  AuditResult,
  type AdminMFA,
} from "../../../../../generated/prisma/client.js";
import {
  AppError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
} from "../../../../common/errors/app-error.js";
import {
  decryptMfaSecret,
  encryptMfaSecret,
  generateRandomToken,
  generateRecoveryCodes,
  generateTotpEnrollment,
  hashIpAddress,
  hashOpaqueToken,
  hashPassword,
  normalizeRecoveryCode,
  signAdminToken,
  verifyAdminToken,
  verifyPassword,
  verifyTotpCode,
} from "../../../../common/security/crypto.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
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
  ChangePasswordInput,
  MfaVerifyInput,
  StepUpVerifyInput,
} from "../validations/admin-auth.validation.js";

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const ACCESS_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_MFA_FAILURES = 5;
const PASSWORD_LOCKOUT_ATTEMPTS = 5;
const PASSWORD_LOCKOUT_MS = 15 * 60 * 1000;

export class AdminAuthService {
  constructor(
    private readonly repo: AdminAuthRepository = adminAuthRepository
  ) {}

  private async extractChallengeClaims(authHeader?: string) {
    if (!authHeader?.startsWith("Bearer ")) {
      throw new UnauthorizedError(
        "Admin MFA token required.",
        "MFA_CHALLENGE_REQUIRED"
      );
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedError(
        "Admin MFA token required.",
        "MFA_CHALLENGE_REQUIRED"
      );
    }
    let claims;
    try {
      claims = await verifyAdminToken(token);
    } catch {
      throw new UnauthorizedError(
        "Invalid or expired MFA token.",
        "MFA_CHALLENGE_INVALID"
      );
    }
    if (claims.tokenType !== "admin_mfa_challenge") {
      throw new UnauthorizedError(
        "Invalid or expired MFA token.",
        "MFA_CHALLENGE_INVALID"
      );
    }
    return { claims, token };
  }

  private async requireValidChallenge(
    authHeader: string | undefined
  ) {
    const { claims, token } = await this.extractChallengeClaims(authHeader);
    const session = await this.repo.findSessionWithAdminAndMfa(claims.sessionId);
    const now = new Date();

    if (
      !session ||
      session.adminId !== claims.sub ||
      session.revokedAt !== null ||
      session.expiresAt <= now ||
      session.admin.status !== "ACTIVE"
    ) {
      throw new UnauthorizedError(
        "MFA challenge session is invalid or expired.",
        "MFA_CHALLENGE_SESSION_INVALID"
      );
    }

    if (
      claims.mfaVerified !== false ||
      session.mfaVerified ||
      session.tokenHash !== hashOpaqueToken(token)
    ) {
      throw new UnauthorizedError(
        "MFA challenge session is invalid or expired.",
        "MFA_CHALLENGE_SESSION_INVALID"
      );
    }

    return { claims, token, session };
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
        targetId: hashOpaqueToken(normalizedEmail).slice(0, 32),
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

    const expiredLockout =
      admin.lockedUntil !== null && admin.lockedUntil <= new Date();
    const priorFailedAttempts = expiredLockout ? 0 : admin.failedLoginAttempts;

    const validPassword = verifyPassword(input.password, admin.passwordHash);
    if (!validPassword) {
      const nextAttempts = priorFailedAttempts + 1;
      const lockedUntil =
        nextAttempts >= PASSWORD_LOCKOUT_ATTEMPTS
          ? new Date(Date.now() + PASSWORD_LOCKOUT_MS)
          : null;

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

    const session = await this.repo.createSession({
      adminId: admin.id,
      tokenHash: hashOpaqueToken(generateRandomToken(32)),
      mfaVerified: false,
      ipHash: hashIpAddress(context.ip),
      userAgent: (context.userAgent ?? "").slice(0, 200),
      expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
    });

    const challengeToken = await signAdminToken({
      sub: admin.id,
      sessionId: session.id,
      roleCode: admin.role.code,
      mfaVerified: false,
      tokenType: "admin_mfa_challenge",
    });

    const bound = await this.repo.bindChallengeSessionToken(
      session.id,
      hashOpaqueToken(challengeToken)
    );
    if (!bound) {
      throw new UnauthorizedError(
        "Unable to initialize MFA challenge session.",
        "MFA_CHALLENGE_SESSION_INVALID"
      );
    }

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

  async enrollMfa(
    authHeader: string | undefined,
    context: { requestId: string; ip?: string }
  ) {
    const { session } = await this.requireValidChallenge(authHeader);
    const admin = session.admin;

    if (admin.mfa?.isEnabled) {
      throw new ForbiddenError("MFA is already active for this administrator.");
    }

    const { secretBase32, otpauthUri } = generateTotpEnrollment(admin.email);
    const recoveryCodes = generateRecoveryCodes();
    const recoveryCodeHashes = recoveryCodes.map((code) =>
      hashOpaqueToken(normalizeRecoveryCode(code))
    );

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

  private async verifyCodeAgainstMfa(
    mfa: AdminMFA,
    code: string
  ): Promise<{ totpValid: boolean; recoveryHash: string | null }> {
    const secret = decryptMfaSecret(mfa.secretEncrypted);
    const totpValid = verifyTotpCode(secret, code);
    const normalizedHash = hashOpaqueToken(normalizeRecoveryCode(code));
    const legacyHash = hashOpaqueToken(code.trim().toUpperCase());
    const recoveryHash = mfa.recoveryCodeHashes.includes(normalizedHash)
      ? normalizedHash
      : mfa.recoveryCodeHashes.includes(legacyHash)
        ? legacyHash
        : null;
    return { totpValid, recoveryHash };
  }

  private async recordMfaFailure(
    sessionId: string,
    adminId: string,
    context: { requestId: string; ip?: string }
  ) {
    const attempts = await this.repo.incrementMfaFailedAttempts(sessionId);
    if (attempts >= MAX_MFA_FAILURES) {
      await this.repo.failMfaSession(
        sessionId,
        "MFA verification failed too many times"
      );
    }
    await writeAdminAuditLog({
      adminId,
      action: "ADMIN_MFA_FAILED",
      targetType: "admin_session",
      targetId: sessionId,
      reason: "Invalid TOTP or recovery code submitted",
      requestId: context.requestId,
      ip: context.ip,
      result: AuditResult.FAILURE,
    });
    if (attempts >= MAX_MFA_FAILURES) {
      throw new TooManyRequestsError(
        "Too many invalid MFA attempts. Sign in again.",
        "MFA_ATTEMPTS_EXCEEDED"
      );
    }
  }

  private async recordStepUpFailure(
    sessionId: string,
    adminId: string,
    context: { requestId: string; ip?: string }
  ) {
    const attempts = await this.repo.incrementMfaFailedAttempts(sessionId);
    if (attempts >= MAX_MFA_FAILURES) {
      await this.repo.failMfaSession(
        sessionId,
        "Step-up verification failed too many times"
      );
    }
    await writeAdminAuditLog({
      adminId,
      action: "ADMIN_STEP_UP_FAILED",
      targetType: "admin_session",
      targetId: sessionId,
      reason: "Invalid step-up MFA code",
      requestId: context.requestId,
      ip: context.ip,
      result: AuditResult.FAILURE,
    });
    if (attempts >= MAX_MFA_FAILURES) {
      throw new TooManyRequestsError(
        "Too many invalid MFA attempts. Sign in again.",
        "MFA_ATTEMPTS_EXCEEDED"
      );
    }
  }

  async verifyMfa(
    authHeader: string | undefined,
    input: MfaVerifyInput,
    context: { requestId: string; ip?: string }
  ) {
    const { token, session } = await this.requireValidChallenge(authHeader);
    const mfa = session.admin.mfa;
    if (!mfa) {
      throw new ForbiddenError("MFA enrollment must be initialized first.");
    }

    const { totpValid, recoveryHash } = await this.verifyCodeAgainstMfa(
      mfa,
      input.code
    );
    if (!totpValid && !recoveryHash) {
      await this.recordMfaFailure(session.id, session.admin.id, context);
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
    const now = new Date();
    const expectedTokenHash = hashOpaqueToken(token);
    const nextTokenHash = hashOpaqueToken(nextAccessToken);

    await this.repo.withTransaction(async (tx) => {
      if (recoveryHash) {
        const consumed = await this.repo.consumeRecoveryCodeTx(
          tx,
          mfa.id,
          recoveryHash
        );
        if (!consumed) {
          throw new UnauthorizedError(
            "Invalid MFA verification code.",
            "MFA_INVALID_CODE"
          );
        }
      }

      await this.repo.enableMfaTx(tx, {
        mfaId: mfa.id,
        verifiedAt: mfa.verifiedAt ?? now,
      });

      const activated = await this.repo.activateMfaSessionTx(tx, {
        sessionId: session.id,
        expectedTokenHash,
        tokenHash: nextTokenHash,
        expiresAt: new Date(now.getTime() + ACCESS_SESSION_TTL_MS),
      });
      if (activated.count !== 1) {
        throw new UnauthorizedError(
          "MFA challenge has already been used or expired.",
          "MFA_CHALLENGE_REPLAYED"
        );
      }

      await this.repo.touchLastLoginTx(tx, session.admin.id);
    });

    await writeAdminAuditLog({
      adminId: session.admin.id,
      action: "ADMIN_MFA_VERIFIED",
      targetType: "admin_session",
      targetId: session.id,
      reason: recoveryHash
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

  async verifyStepUp(
    admin: AuthenticatedAdminUser,
    input: StepUpVerifyInput,
    context: { requestId: string; ip?: string }
  ) {
    const session = await this.repo.findSessionWithAdminAndMfa(admin.sessionId);
    if (
      !session ||
      session.adminId !== admin.id ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date() ||
      session.admin.status !== "ACTIVE" ||
      !session.mfaVerified
    ) {
      throw new UnauthorizedError(
        "Admin session has expired or been revoked.",
        "ADMIN_SESSION_REVOKED"
      );
    }

    const mfa = session.admin.mfa;
    if (!mfa?.isEnabled) {
      throw new ForbiddenError(
        "MFA must be enabled before step-up verification.",
        "MFA_REQUIRED"
      );
    }

    const { totpValid, recoveryHash } = await this.verifyCodeAgainstMfa(
      mfa,
      input.code
    );
    if (!totpValid && !recoveryHash) {
      await this.recordStepUpFailure(session.id, admin.id, context);
      throw new UnauthorizedError(
        "Invalid MFA verification code.",
        "MFA_INVALID_CODE"
      );
    }

    await this.repo.withTransaction(async (tx) => {
      if (recoveryHash) {
        const consumed = await this.repo.consumeRecoveryCodeTx(
          tx,
          mfa.id,
          recoveryHash
        );
        if (!consumed) {
          throw new UnauthorizedError(
            "Invalid MFA verification code.",
            "MFA_INVALID_CODE"
          );
        }
      }
      await this.repo.updateStepUpVerifiedAtTx(tx, session.id);
    });

    await writeAdminAuditLog({
      adminId: admin.id,
      action: "ADMIN_STEP_UP_VERIFIED",
      targetType: "admin_session",
      targetId: session.id,
      reason: recoveryHash
        ? "Step-up verified with single-use recovery code"
        : "Step-up verified with TOTP",
      requestId: context.requestId,
      ip: context.ip,
    });

    return {
      verified: true,
      stepUpVerifiedAt: new Date(),
    };
  }

  async changePassword(
    admin: AuthenticatedAdminUser,
    input: ChangePasswordInput,
    context: { requestId: string; ip?: string }
  ) {
    const account = await this.repo.findAdminByEmailWithRoleAndMfa(admin.email);
    if (
      !account ||
      account.id !== admin.id ||
      account.status !== "ACTIVE"
    ) {
      throw new UnauthorizedError(
        "Admin session has expired or been revoked.",
        "ADMIN_SESSION_REVOKED"
      );
    }

    if (!verifyPassword(input.currentPassword, account.passwordHash)) {
      await writeAdminAuditLog({
        adminId: admin.id,
        action: "ADMIN_PASSWORD_CHANGE_FAILED",
        targetType: "admin_account",
        targetId: admin.id,
        reason: "Current password verification failed",
        requestId: context.requestId,
        ip: context.ip,
        result: AuditResult.FAILURE,
      });
      throw new UnauthorizedError(
        "Current password is incorrect.",
        "ADMIN_BAD_CREDENTIALS"
      );
    }

    if (verifyPassword(input.newPassword, account.passwordHash)) {
      throw new AppError(
        409,
        "PASSWORD_REUSE",
        "New password must be different from the current password."
      );
    }

    const nextHash = hashPassword(input.newPassword);
    await this.repo.withTransaction(async (tx) => {
      await this.repo.changePasswordAndRevokeSessionsTx(
        tx,
        admin.id,
        nextHash,
        "Password changed; re-authentication required"
      );
    });

    await writeAdminAuditLog({
      adminId: admin.id,
      action: "ADMIN_PASSWORD_CHANGED",
      targetType: "admin_account",
      targetId: admin.id,
      reason: "Administrator changed password",
      requestId: context.requestId,
      ip: context.ip,
    });
  }

  async listSessions(adminId: string): Promise<AdminSessionSummaryDto[]> {
    const sessions = await this.repo.findSessionsByAdminId(adminId);
    return sessions.map(toAdminSessionSummaryDto);
  }

  async revokeAllSessions(
    admin: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<void> {
    await this.repo.revokeAllSessionsForAdmin(
      admin.id,
      "Administrator revoked all sessions"
    );
    await writeAdminAuditLog({
      adminId: admin.id,
      action: "ADMIN_ALL_SESSIONS_REVOKED",
      targetType: "admin_account",
      targetId: admin.id,
      reason: "Administrator revoked all active sessions",
      requestId: context.requestId,
      ip: context.ip,
    });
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
      !actor.permissions.has("platform.staff.manage")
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
