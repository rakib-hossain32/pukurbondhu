import type { FarmMember } from "../../../../generated/prisma/client.js";
import type { FarmMemberDto } from "../dto/farm-members.dto.js";

export function toFarmMemberDto(
  member: FarmMember & { pondScopes: Array<{ pondId: string }> }
): FarmMemberDto {
  return {
    id: member.id,
    farmId: member.farmId,
    userId: member.userId,
    nameBn: member.nameBn,
    phone: member.phone,
    role: member.role,
    inviteStatus: member.inviteStatus,
    status: member.status,
    invitedByUserId: member.invitedByUserId,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
    pondScopes: member.pondScopes.map((s) => ({ pondId: s.pondId })),
  };
}
