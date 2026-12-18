import type { AuthUserSummaryDto } from "../dto/auth.dto.js";

export function toAuthUserSummaryDto(user: {
  id: string;
  phone: string;
  displayNameBn: string;
  displayNameEn: string;
  locale: string;
  activeRole: string;
}): AuthUserSummaryDto {
  return {
    id: user.id,
    phone: user.phone,
    displayNameBn: user.displayNameBn,
    displayNameEn: user.displayNameEn,
    locale: user.locale,
    activeRole: user.activeRole,
  };
}
