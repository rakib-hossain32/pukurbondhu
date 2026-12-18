import type { UserProfileDto } from "../dto/users.dto.js";

export function toUserProfileDto(user: {
  id: string;
  phone: string;
  displayNameBn: string;
  displayNameEn: string;
  locale: string;
  activeRole: string;
  status: string;
  createdAt?: Date;
}): UserProfileDto {
  return {
    id: user.id,
    phone: user.phone,
    displayNameBn: user.displayNameBn,
    displayNameEn: user.displayNameEn,
    locale: user.locale,
    activeRole: user.activeRole,
    status: user.status,
    ...(user.createdAt !== undefined ? { createdAt: user.createdAt } : {}),
  };
}
