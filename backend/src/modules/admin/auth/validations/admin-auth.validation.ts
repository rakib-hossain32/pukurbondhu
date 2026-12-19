import { z } from "zod";

export const AdminLoginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(200),
});

export const MfaVerifySchema = z.object({
  code: z.string().trim().min(6).max(32),
});

export const StepUpVerifySchema = z.object({
  code: z.string().trim().min(6).max(32),
});

export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(8).max(200),
    newPassword: z.string().min(12, "New password must be at least 12 characters.").max(200),
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: "New password must be different from current password.",
    path: ["newPassword"],
  });

export type AdminLoginInput = z.infer<typeof AdminLoginSchema>;
export type MfaVerifyInput = z.infer<typeof MfaVerifySchema>;
export type StepUpVerifyInput = z.infer<typeof StepUpVerifySchema>;
export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;
