import { FarmRole } from "../../../../generated/prisma/client.js";
import { ForbiddenError, NotFoundError } from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import type { FarmMemberDto } from "../dto/farm-members.dto.js";
import { toFarmMemberDto } from "../mappers/farm-members.mapper.js";
import {
  farmMembersRepository,
  type FarmMembersRepository,
} from "../repositories/farm-members.repository.js";
import type {
  InviteMemberInput,
  UpdatePondScopeInput,
} from "../validations/farm-members.validation.js";

export class FarmMembersService {
  constructor(
    private readonly repo: FarmMembersRepository = farmMembersRepository
  ) {}

  async listMembers(farmId: string): Promise<FarmMemberDto[]> {
    const members = await this.repo.findActiveByFarm(farmId);
    return members.map(toFarmMemberDto);
  }

  async inviteMember(
    farmId: string,
    actor: AuthenticatedMobileUser,
    body: InviteMemberInput,
    requestId: string
  ): Promise<FarmMemberDto> {
    const created = await this.repo.withTransaction(async (tx) => {
      const matchedUser = await this.repo.findUserIdByPhone(tx, body.phone);

      let validatedPondIds: string[] = [];
      if (body.role === "WORKER" && body.assignedPondIds.length > 0) {
        const uniquePondIds = Array.from(new Set(body.assignedPondIds));
        const validPonds = await this.repo.findValidPondsInFarm(
          tx,
          farmId,
          uniquePondIds
        );
        if (validPonds.length !== uniquePondIds.length) {
          throw new ForbiddenError(
            "নির্বাচিত পুকুর এই খামারের অন্তর্ভুক্ত নয়।",
            "CROSS_FARM_REFERENCE_FORBIDDEN"
          );
        }
        validatedPondIds = validPonds.map((p) => p.id);
      }

      const member = await this.repo.createMember(tx, {
        farmId,
        userId: matchedUser?.id ?? null,
        nameBn: body.nameBn,
        phone: body.phone,
        role: body.role as FarmRole,
        inviteStatus: matchedUser ? "ACCEPTED" : "PENDING",
        invitedByUserId: actor.id,
      });

      if (validatedPondIds.length > 0) {
        await this.repo.replaceMemberPondScopes(tx, member.id, validatedPondIds);
      }

      await this.repo.createMemberAuditEvent(tx, {
        farmId,
        entityId: member.id,
        actionBn: "নতুন সদস্য আমন্ত্রণ",
        actorUserId: actor.id,
        actorNameBn: actor.displayNameBn,
        reasonBn: `Invited ${body.role}`,
        nextJson: { role: body.role, assignedPondIds: validatedPondIds },
        requestId,
      });

      return this.repo.findMemberByIdWithScopes(tx, member.id);
    });

    return toFarmMemberDto(created);
  }

  async updateMemberPondScopes(
    farmId: string,
    memberId: string,
    body: UpdatePondScopeInput
  ) {
    return this.repo.withTransaction(async (tx) => {
      const targetMember = await this.repo.findMemberInFarm(tx, farmId, memberId);
      if (!targetMember) {
        throw new NotFoundError("এই খামারের সদস্য খুঁজে পাওয়া যায়নি।");
      }

      const uniquePondIds = Array.from(new Set(body.pondIds));
      if (uniquePondIds.length > 0) {
        const validPonds = await this.repo.findValidPondsInFarm(
          tx,
          farmId,
          uniquePondIds
        );
        if (validPonds.length !== uniquePondIds.length) {
          throw new ForbiddenError(
            "নির্বাচিত পুকুর এই খামারের অন্তর্ভুক্ত নয়।",
            "CROSS_FARM_REFERENCE_FORBIDDEN"
          );
        }
      }

      return this.repo.overwritePondScopes(tx, memberId, uniquePondIds);
    });
  }
}

export const farmMembersService = new FarmMembersService();
