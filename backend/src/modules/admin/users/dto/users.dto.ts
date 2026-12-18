export interface AdminUserSummaryDto {
  id: string;
  maskedPhone: string;
  displayNameBn: string;
  displayNameEn: string;
  locale: string;
  activeRole: string;
  status: string;
  lastActiveAt: Date | null;
  createdAt: Date;
  ownedFarmCount: number;
  membershipCount: number;
}

export interface AdminUserStatusDto {
  id: string;
  maskedPhone: string;
  displayNameBn: string;
  status: string;
}

export interface AdminDeletionRequestDto {
  id: string;
  userId: string;
  reason: string;
  status: string;
  requestedAt: Date;
  scheduledEraseAt: Date | null;
  reviewedByAdminId: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  executedAt: Date | null;
  user: {
    id: string;
    displayNameBn: string;
    displayNameEn: string;
    status: string;
    maskedPhone: string;
  };
}
