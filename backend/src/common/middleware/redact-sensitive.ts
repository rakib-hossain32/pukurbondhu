const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|authorization|cookie|otp|recovery|secretEncrypted|passwordHash|refreshToken|accessToken|jwt)/i;

const PHONE_KEY_PATTERN = /(phone|mobile|buyerPhone)/i;

export function maskPhoneNumber(phone: string): string;
export function maskPhoneNumber(phone: string | null | undefined): string | null;
export function maskPhoneNumber(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }
  const normalized = phone.trim();
  if (normalized.length <= 5) {
    return "****";
  }
  const prefix = normalized.slice(0, Math.min(6, normalized.length - 3));
  const suffix = normalized.slice(-2);
  return `${prefix}${"*".repeat(Math.max(3, normalized.length - prefix.length - 2))}${suffix}`;
}

export function redactSensitiveObject(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (depth > 6) {
    return "[TRUNCATED]";
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveObject(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else if (PHONE_KEY_PATTERN.test(k) && typeof v === "string") {
        out[k] = maskPhoneNumber(v);
      } else {
        out[k] = redactSensitiveObject(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}
