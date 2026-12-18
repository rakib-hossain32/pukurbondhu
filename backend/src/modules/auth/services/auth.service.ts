import crypto from "node:crypto";
import {
  AppError,
  ForbiddenError,
  UnauthorizedError,
} from "../../../common/errors/app-error.js";
import {
  generateRandomToken,
  hashIpAddress,
  hashOpaqueToken,
  signMobileAccessToken,
} from "../../../common/security/crypto.js";
import { env } from "../../../config/env.js";
import type {
  DeleteAccountResponseDto,
  RefreshResponseDto,
  RequestOtpResponseDto,
  VerifyOtpResponseDto,
} from "../dto/auth.dto.js";
import { toAuthUserSummaryDto } from "../mappers/auth.mapper.js";
import {
  authRepository,
  type AuthRepository,
} from "../repositories/auth.repository.js";
import type {
  DeleteAccountInput,
  RefreshInput,
  RequestOtpInput,
  VerifyOtpInput,
} from "../validations/auth.validation.js";

let testOtpSink: ((phone: string, code: string) => void) | null = null;

/** Registers an in-memory test delivery hook; production never returns OTP codes in JSON. */
export function setTestOtpSink(sink: ((phone: string, code: string) => void) | null): void {
  testOtpSink = sink;
}

export class AuthService {
  constructor(private readonly repo: AuthRepository = authRepository) {}

  async requestOtp(
    input: RequestOtpInput,
    ip: string | undefined
  ): Promise<RequestOtpResponseDto> {
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const challenge = await this.repo.createOtpChallenge({
      phone: input.phone,
      codeHash: hashOpaqueToken(`${input.phone}:${otpCode}`),
      purpose: input.purpose,
      expiresAt,
      requestIpHash: hashIpAddress(ip),
    });

    if (env.nodeEnv === "test" && testOtpSink) {
      testOtpSink(input.phone, otpCode);
    }

    return {
      challengeId: challenge.id,
      expiresAt: challenge.expiresAt.toISOString(),
      deliveryStatus: env.integrations.smsOtpConfigured
        ? "SENT"
        : "NOT_CONFIGURED",
    };
  }

  async verifyOtp(input: VerifyOtpInput): Promise<VerifyOtpResponseDto> {
    const challenge = await this.repo.findOtpChallengeById(input.challengeId);

    if (
      !challenge ||
      challenge.phone !== input.phone ||
      challenge.consumedAt !== null ||
      challenge.expiresAt <= new Date()
    ) {
      throw new UnauthorizedError("ওটিপি কোডের মেয়াদ শেষ বা অবৈধ।", "OTP_INVALID");
    }

    if (challenge.attempts >= 5) {
      throw new ForbiddenError("অতিরিক্ত ভুল ওটিপি চেষ্টায় চ্যালেঞ্জ লক হয়েছে।", "OTP_LOCKED");
    }

    const expectedHash = hashOpaqueToken(`${input.phone}:${input.code}`);
    if (challenge.codeHash !== expectedHash) {
      await this.repo.incrementOtpAttempts(challenge.id);
      throw new UnauthorizedError("ভুল ওটিপি কোড প্রদান করা হয়েছে।", "OTP_MISMATCH");
    }

    return this.repo.withTransaction(async (tx) => {
      await this.repo.consumeOtpChallenge(tx, challenge.id);

      const user = await this.repo.upsertMobileUser(tx, {
        phone: input.phone,
        displayNameBn: input.displayNameBn,
        displayNameEn: input.displayNameEn,
      });

      if (user.status !== "ACTIVE") {
        throw new ForbiddenError("এই অ্যাকাউন্টটি সক্রিয় নয়।", "ACCOUNT_INACTIVE");
      }

      await this.repo.acceptPendingFarmInvites(tx, input.phone, user.id);

      const refreshToken = generateRandomToken(36);
      const session = await this.repo.createUserSession(tx, {
        userId: user.id,
        deviceId: input.deviceId,
        refreshTokenHash: hashOpaqueToken(refreshToken),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      });

      const accessToken = await signMobileAccessToken({
        sub: user.id,
        sessionId: session.id,
      });

      return {
        accessToken,
        refreshToken,
        sessionId: session.id,
        user: toAuthUserSummaryDto(user),
      };
    });
  }

  async refreshSession(input: RefreshInput): Promise<RefreshResponseDto> {
    const existing = await this.repo.findSessionByRefreshTokenHash(
      hashOpaqueToken(input.refreshToken)
    );

    if (
      !existing ||
      existing.revokedAt !== null ||
      existing.expiresAt <= new Date() ||
      existing.user.status !== "ACTIVE"
    ) {
      throw new UnauthorizedError("রিফ্রেশ টোকেন অবৈধ বা বাতিল।", "SESSION_REVOKED");
    }

    const newRefreshToken = generateRandomToken(36);
    const updated = await this.repo.rotateSessionRefreshToken(
      existing.id,
      hashOpaqueToken(newRefreshToken)
    );

    const accessToken = await signMobileAccessToken({
      sub: existing.userId,
      sessionId: updated.id,
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
    };
  }

  async logout(sessionId: string): Promise<void> {
    await this.repo.revokeSessionById(sessionId);
  }

  async requestAccountDeletion(
    userId: string,
    input: DeleteAccountInput
  ): Promise<DeleteAccountResponseDto> {
    const existingPending = await this.repo.findPendingDeletionRequest(userId);
    if (existingPending) {
      throw new AppError(
        409,
        "DELETION_ALREADY_REQUESTED",
        "ইতিমধ্যেই অ্যাকাউন্ট মুছে ফেলার আবেদন প্রক্রিয়াধীন আছে।"
      );
    }

    const scheduledEraseAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    const requestRecord = await this.repo.withTransaction(async (tx) => {
      const created = await this.repo.createAccountDeletionRequest(tx, {
        userId,
        reason: input.reason,
        scheduledEraseAt,
      });

      await this.repo.markUserDeletionPending(tx, userId);
      await this.repo.revokeAllUserSessions(tx, userId);

      return created;
    });

    return {
      deletionRequestId: requestRecord.id,
      status: requestRecord.status,
      scheduledEraseAt: requestRecord.scheduledEraseAt?.toISOString(),
    };
  }
}

export const authService = new AuthService();
