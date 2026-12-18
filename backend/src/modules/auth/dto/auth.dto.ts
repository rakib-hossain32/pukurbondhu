export interface AuthUserSummaryDto {
  id: string;
  phone: string;
  displayNameBn: string;
  displayNameEn: string;
  locale: string;
  activeRole: string;
}

export interface RequestOtpResponseDto {
  challengeId: string;
  expiresAt: string;
  deliveryStatus: "SENT" | "NOT_CONFIGURED";
}

export interface VerifyOtpResponseDto {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  user: AuthUserSummaryDto;
}

export interface RefreshResponseDto {
  accessToken: string;
  refreshToken: string;
}

export interface DeleteAccountResponseDto {
  deletionRequestId: string;
  status: string;
  scheduledEraseAt: string | undefined;
}
