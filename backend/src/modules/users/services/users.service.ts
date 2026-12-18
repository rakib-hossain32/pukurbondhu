import { NotFoundError } from "../../../common/errors/app-error.js";
import type { UserProfileDto } from "../dto/users.dto.js";
import { toUserProfileDto } from "../mappers/users.mapper.js";
import {
  usersRepository,
  type UsersRepository,
} from "../repositories/users.repository.js";
import type { UpdateProfileInput } from "../validations/users.validation.js";

export class UsersService {
  constructor(private readonly repo: UsersRepository = usersRepository) {}

  async getProfile(userId: string): Promise<UserProfileDto> {
    const user = await this.repo.findProfileById(userId);
    if (!user) {
      throw new NotFoundError("ব্যবহারকারীর প্রোফাইল পাওয়া যায়নি।");
    }
    return toUserProfileDto(user);
  }

  async updateProfile(
    userId: string,
    input: UpdateProfileInput
  ): Promise<UserProfileDto> {
    const existing = await this.repo.findProfileById(userId);
    if (!existing) {
      throw new NotFoundError("ব্যবহারকারীর প্রোফাইল পাওয়া যায়নি।");
    }
    const updated = await this.repo.updateProfile(userId, input);
    return toUserProfileDto(updated);
  }
}

export const usersService = new UsersService();
