import { z } from "zod";

export const AdminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const MfaVerifySchema = z.object({
  code: z.string().min(6).max(32),
});

export type AdminLoginInput = z.infer<typeof AdminLoginSchema>;
export type MfaVerifyInput = z.infer<typeof MfaVerifySchema>;
