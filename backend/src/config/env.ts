import { z } from "zod";

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function isValidPostgresUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "postgres:" || url.protocol === "postgresql:";
  } catch {
    return false;
  }
}

function parseCorsOrigins(raw: string): string[] {
  const origins = raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  for (const origin of origins) {
    try {
      const url = new URL(origin);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error("Unsupported CORS origin protocol");
      }
    } catch {
      throw new Error(
        `CORS_ALLOWED_ORIGINS contains an invalid origin: ${origin}`
      );
    }
  }

  return origins;
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().max(65535).default(4000),
  APP_TIMEZONE: z
    .string()
    .default("Asia/Dhaka")
    .refine(isValidTimeZone, "APP_TIMEZONE must be a valid IANA timezone."),
  DATABASE_URL: z.string().optional(),
  MOBILE_JWT_SECRET: z.string().min(16).optional(),
  ADMIN_JWT_SECRET: z.string().min(16).optional(),
  MFA_ENCRYPTION_KEY: z.string().min(16).optional(),
  AUDIT_IP_SALT: z.string().min(8).optional(),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://localhost:3120"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  SMS_OTP_PROVIDER_URL: z.string().optional(),
  SMS_OTP_API_KEY: z.string().optional(),
  OBJECT_STORAGE_BUCKET: z.string().optional(),
  OBJECT_STORAGE_REGION: z.string().optional(),
  FCM_SERVICE_ACCOUNT_JSON: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  GOOGLE_PLAY_VITALS_CREDENTIALS: z.string().optional(),
  CLOUD_BACKUP_BUCKET: z.string().optional(),
  RETENTION_OTP_CHALLENGE_DAYS: z.coerce.number().int().min(1).max(3650).default(7),
  RETENTION_USER_SESSION_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
  RETENTION_ADMIN_SESSION_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
  RETENTION_IDEMPOTENCY_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
  RETENTION_API_METRIC_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
});

export type AppEnv = ReturnType<typeof loadEnv>;

export function loadEnv(source?: NodeJS.ProcessEnv) {
  if (!source) {
    // Load local .env (Node 20.6+ native loader) when variables are not already provided by the process/host.
    try {
      process.loadEnvFile?.();
    } catch {
      // Missing .env in CI/production is expected; platform env vars take precedence.
    }
  }

  const parsed = EnvSchema.parse(source ?? process.env);
  const isProd = parsed.NODE_ENV === "production";

  if (isProd) {
    if (!parsed.DATABASE_URL || !isValidPostgresUrl(parsed.DATABASE_URL)) {
      throw new Error(
        "DATABASE_URL must be a valid PostgreSQL connection URL in production."
      );
    }
    if (!parsed.MOBILE_JWT_SECRET || parsed.MOBILE_JWT_SECRET.length < 32) {
      throw new Error("MOBILE_JWT_SECRET must be at least 32 characters in production.");
    }
    if (!parsed.ADMIN_JWT_SECRET || parsed.ADMIN_JWT_SECRET.length < 32) {
      throw new Error("ADMIN_JWT_SECRET must be at least 32 characters in production.");
    }
    if (parsed.MOBILE_JWT_SECRET === parsed.ADMIN_JWT_SECRET) {
      throw new Error("MOBILE_JWT_SECRET and ADMIN_JWT_SECRET must be strictly distinct.");
    }
    if (!parsed.MFA_ENCRYPTION_KEY || parsed.MFA_ENCRYPTION_KEY.length < 32) {
      throw new Error("MFA_ENCRYPTION_KEY must be at least 32 characters in production.");
    }
    if (!parsed.AUDIT_IP_SALT || parsed.AUDIT_IP_SALT.length < 16) {
      throw new Error("AUDIT_IP_SALT must be at least 16 characters in production.");
    }
    if (
      parsed.MFA_ENCRYPTION_KEY === parsed.MOBILE_JWT_SECRET ||
      parsed.MFA_ENCRYPTION_KEY === parsed.ADMIN_JWT_SECRET
    ) {
      throw new Error("MFA_ENCRYPTION_KEY must be distinct from JWT secrets.");
    }
  }

  return {
    nodeEnv: parsed.NODE_ENV,
    isProduction: isProd,
    isTest: parsed.NODE_ENV === "test",
    port: parsed.PORT,
    appTimezone: parsed.APP_TIMEZONE,
    databaseUrl: parsed.DATABASE_URL ?? "",
    mobileJwtSecret:
      parsed.MOBILE_JWT_SECRET ?? "dev-only-mobile-jwt-secret-key-32ch",
    adminJwtSecret:
      parsed.ADMIN_JWT_SECRET ?? "dev-only-admin-jwt-secret-key-32ch",
    mfaEncryptionKey:
      parsed.MFA_ENCRYPTION_KEY ?? "dev-only-aes-256-gcm-mfa-secret32",
    auditIpSalt: parsed.AUDIT_IP_SALT ?? "dev-only-audit-ip-salt",
    corsAllowedOrigins: parseCorsOrigins(parsed.CORS_ALLOWED_ORIGINS),
    trustProxyHops: parsed.TRUST_PROXY_HOPS,
    integrations: {
      smsOtpConfigured: Boolean(
        parsed.SMS_OTP_PROVIDER_URL && parsed.SMS_OTP_API_KEY
      ),
      objectStorageConfigured: Boolean(
        parsed.OBJECT_STORAGE_BUCKET && parsed.OBJECT_STORAGE_REGION
      ),
      fcmConfigured: Boolean(parsed.FCM_SERVICE_ACCOUNT_JSON),
      sentryConfigured: Boolean(parsed.SENTRY_DSN),
      playVitalsConfigured: Boolean(parsed.GOOGLE_PLAY_VITALS_CREDENTIALS),
      cloudBackupConfigured: Boolean(parsed.CLOUD_BACKUP_BUCKET),
    },
    retention: {
      otpChallengeDays: parsed.RETENTION_OTP_CHALLENGE_DAYS,
      userSessionDays: parsed.RETENTION_USER_SESSION_DAYS,
      adminSessionDays: parsed.RETENTION_ADMIN_SESSION_DAYS,
      idempotencyRecordDays: parsed.RETENTION_IDEMPOTENCY_DAYS,
      apiRequestMetricLogDays: parsed.RETENTION_API_METRIC_DAYS,
    },
  };
}

export const env = loadEnv();
