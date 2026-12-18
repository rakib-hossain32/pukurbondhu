import { getPrisma } from "../../../database/prisma-client.js";
import type { UpdateProfileInput } from "../validations/users.validation.js";

export class UsersRepository {
  findProfileById(userId: string) {
    return getPrisma().user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        displayNameBn: true,
        displayNameEn: true,
        locale: true,
        activeRole: true,
        status: true,
        createdAt: true,
      },
    });
  }

  updateProfile(userId: string, data: UpdateProfileInput) {
    return getPrisma().user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        phone: true,
        displayNameBn: true,
        displayNameEn: true,
        locale: true,
        activeRole: true,
        status: true,
      },
    });
  }
}

export const usersRepository = new UsersRepository();
