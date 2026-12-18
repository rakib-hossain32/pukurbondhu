import { z } from "zod";
import { BD_PHONE_REGEX } from "../../auth/validations/auth.validation.js";

export const InviteMemberSchema = z.object({
  nameBn: z.string().min(2).max(100),
  phone: z.string().regex(BD_PHONE_REGEX, "বাংলাদেশি মোবাইল নম্বর (+8801XXXXXXXXX) দিন।"),
  role: z.enum(["MANAGER", "WORKER", "ACCOUNTANT"]),
  assignedPondIds: z.array(z.string().uuid()).default([]),
});

export const UpdatePondScopeSchema = z.object({
  pondIds: z.array(z.string().uuid()),
});

export type InviteMemberInput = z.infer<typeof InviteMemberSchema>;
export type UpdatePondScopeInput = z.infer<typeof UpdatePondScopeSchema>;
