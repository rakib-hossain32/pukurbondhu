import { z } from "zod";
import { BD_PHONE_REGEX } from "../../../common/validation/patterns.js";

export { BD_PHONE_REGEX };

export const RequestOtpSchema = z.object({
  phone: z.string().regex(BD_PHONE_REGEX, "বাংলাদেশি মোবাইল নম্বর (+8801XXXXXXXXX) দিন।"),
  purpose: z.enum(["LOGIN", "ACCOUNT_DELETE"]).default("LOGIN"),
});

export const VerifyOtpSchema = z.object({
  challengeId: z.string().uuid(),
  phone: z.string().regex(BD_PHONE_REGEX),
  code: z.string().regex(/^\d{6}$/),
  deviceId: z.string().min(3).max(120).default("android-device"),
  displayNameBn: z.string().min(2).max(100).optional(),
  displayNameEn: z.string().min(2).max(100).optional(),
});

export const RefreshSchema = z.object({
  refreshToken: z.string().min(16),
});

export const DeleteAccountSchema = z.object({
  reason: z.string().min(4).max(400).default("User requested deletion"),
});

export type RequestOtpInput = z.infer<typeof RequestOtpSchema>;
export type VerifyOtpInput = z.infer<typeof VerifyOtpSchema>;
export type RefreshInput = z.infer<typeof RefreshSchema>;
export type DeleteAccountInput = z.infer<typeof DeleteAccountSchema>;
