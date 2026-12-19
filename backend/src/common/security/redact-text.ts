const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g;
const SECRET_ASSIGNMENT_PATTERN =
  /\b(token|secret|password|passwd|api[_-]?key|authorization|refresh[_-]?token|access[_-]?token)\b\s*[:=]\s*["']?[^\s"',;]+/gi;
const HEX_SECRET_PATTERN = /\b[A-Fa-f0-9]{32,}\b/g;
const BD_MOBILE_PATTERN = /(?:\+?880[\s-]?|0)1[3-9]\d(?:[\s-]?\d){7}\b/g;
const INTERNATIONAL_PHONE_PATTERN = /(?<![\w-])\+\d[\d\s().-]{7,18}\d(?![\w-])/g;

export function redactSensitiveText(
  value: string | null | undefined,
  maxLength = 240
): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  const redacted = trimmed
    .replace(EMAIL_PATTERN, "[REDACTED_EMAIL]")
    .replace(BEARER_PATTERN, "[REDACTED_TOKEN]")
    .replace(JWT_PATTERN, "[REDACTED_TOKEN]")
    .replace(SECRET_ASSIGNMENT_PATTERN, (match, key: string) =>
      match.includes("[REDACTED") ? match : `${key}=[REDACTED]`
    )
    .replace(HEX_SECRET_PATTERN, "[REDACTED_SECRET]")
    .replace(BD_MOBILE_PATTERN, "[REDACTED_PHONE]")
    .replace(INTERNATIONAL_PHONE_PATTERN, "[REDACTED_PHONE]");

  if (redacted.length <= maxLength) {
    return redacted;
  }

  const suffix = "...[truncated]";
  return `${redacted.slice(0, Math.max(0, maxLength - suffix.length)).trimEnd()}${suffix}`;
}
import { redactSensitiveObject } from "../middleware/redact-sensitive.js";


function redactNestedStrings(value: unknown, depth: number): unknown {
  if (depth > 8) {
    return "[TRUNCATED]";
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (typeof value === "string") {
    return redactSensitiveText(value, 2000) ?? "";
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactNestedStrings(item, depth + 1));
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(
      value as Record<string, unknown>
    )) {
      out[key] = redactNestedStrings(nested, depth + 1);
    }
    return out;
  }
  return value;
}

export function redactSensitiveValue(value: unknown): unknown {
  return redactNestedStrings(redactSensitiveObject(value), 0);
}
