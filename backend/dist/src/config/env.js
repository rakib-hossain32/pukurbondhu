import { z } from "zod";
// Load local .env (Node 20.6+ native loader) when variables are not already provided by the process/host.
try {
    process.loadEnvFile?.();
}
catch {
    // Missing .env in CI/production is expected; platform env vars take precedence.
}
const EnvSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    APP_TIMEZONE: z.string().default("Asia/Dhaka"),
    DATABASE_URL: z.string().optional(),
    MOBILE_JWT_SECRET: z.string().min(16).optional(),
    ADMIN_JWT_SECRET: z.string().min(16).optional(),
    MFA_ENCRYPTION_KEY: z.string().min(16).optional(),
    AUDIT_IP_SALT: z.string().min(8).optional(),
    CORS_ALLOWED_ORIGINS: z
        .string()
        .default("http://localhost:3000,http://localhost:3120"),
    SMS_OTP_PROVIDER_URL: z.string().optional(),
    SMS_OTP_API_KEY: z.string().optional(),
    OBJECT_STORAGE_BUCKET: z.string().optional(),
    OBJECT_STORAGE_REGION: z.string().optional(),
    FCM_SERVICE_ACCOUNT_JSON: z.string().optional(),
    SENTRY_DSN: z.string().optional(),
    GOOGLE_PLAY_VITALS_CREDENTIALS: z.string().optional(),
    CLOUD_BACKUP_BUCKET: z.string().optional(),
});
export function loadEnv() {
    const parsed = EnvSchema.parse(process.env);
    const isProd = parsed.NODE_ENV === "production";
    if (isProd) {
        if (!parsed.DATABASE_URL) {
            throw new Error("DATABASE_URL is required in production.");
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
    }
    return {
        nodeEnv: parsed.NODE_ENV,
        port: parsed.PORT,
        appTimezone: parsed.APP_TIMEZONE,
        databaseUrl: parsed.DATABASE_URL ?? "",
        mobileJwtSecret: parsed.MOBILE_JWT_SECRET ?? "dev-only-mobile-jwt-secret-key-32ch",
        adminJwtSecret: parsed.ADMIN_JWT_SECRET ?? "dev-only-admin-jwt-secret-key-32ch",
        mfaEncryptionKey: parsed.MFA_ENCRYPTION_KEY ?? "dev-only-aes-256-gcm-mfa-secret32",
        auditIpSalt: parsed.AUDIT_IP_SALT ?? "dev-only-audit-ip-salt",
        corsAllowedOrigins: parsed.CORS_ALLOWED_ORIGINS.split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        integrations: {
            smsOtpConfigured: Boolean(parsed.SMS_OTP_PROVIDER_URL && parsed.SMS_OTP_API_KEY),
            objectStorageConfigured: Boolean(parsed.OBJECT_STORAGE_BUCKET && parsed.OBJECT_STORAGE_REGION),
            fcmConfigured: Boolean(parsed.FCM_SERVICE_ACCOUNT_JSON),
            sentryConfigured: Boolean(parsed.SENTRY_DSN),
            playVitalsConfigured: Boolean(parsed.GOOGLE_PLAY_VITALS_CREDENTIALS),
            cloudBackupConfigured: Boolean(parsed.CLOUD_BACKUP_BUCKET),
        },
    };
}
export const env = loadEnv();
//# sourceMappingURL=env.js.map