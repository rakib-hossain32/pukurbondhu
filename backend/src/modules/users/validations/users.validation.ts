import { z } from "zod";

export const UpdateProfileSchema = z.object({
  displayNameBn: z.string().min(2).max(100).optional(),
  displayNameEn: z.string().min(2).max(100).optional(),
  locale: z.enum(["bn", "en"]).optional(),
});

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
