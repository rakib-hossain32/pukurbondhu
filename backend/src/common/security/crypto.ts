import crypto from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { Secret, TOTP } from "otpauth";
import { env } from "../../config/env.js";

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) {
    return false;
  }
  const expected = Buffer.from(hexDigest, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (actual.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(actual, expected);
}

export function hashOpaqueToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function hashIpAddress(ip: string | undefined): string {
  const raw = ip ?? "unknown";
  return crypto
    .createHmac("sha256", env.auditIpSalt)
    .update(raw)
    .digest("hex")
    .slice(0, 32);
}

export function generateRandomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function generateRecoveryCodes(count = 8): string[] {
  return Array.from({ length: count }, () => {
    const raw = crypto.randomBytes(10).toString("hex").toUpperCase();
    return raw.match(/.{1,5}/g)?.join("-") ?? raw;
  });
}

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]/g, "");
}

export function sha256Hex(payload: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function getAesKey(): Buffer {
  return crypto.createHash("sha256").update(env.mfaEncryptionKey).digest();
}

export function encryptMfaSecret(secretBase32: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getAesKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(secretBase32, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

export function decryptMfaSecret(payload: string): string {
  const [ivB64, tagB64, dataB64] = payload.split(".");
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Invalid encrypted MFA secret payload.");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getAesKey(),
    Buffer.from(ivB64, "base64")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function generateTotpEnrollment(email: string): {
  secretBase32: string;
  otpauthUri: string;
} {
  const secret = new Secret({ size: 20 });
  const totp = new TOTP({
    issuer: "PukurBondhu Admin",
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  });
  return {
    secretBase32: secret.base32,
    otpauthUri: totp.toString(),
  };
}

export function verifyTotpCode(secretBase32: string, code: string): boolean {
  const totp = new TOTP({
    issuer: "PukurBondhu Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  });
  const delta = totp.validate({ token: code.trim(), window: 1 });
  return delta !== null;
}

export type MobileAccessClaims = {
  sub: string;
  sessionId: string;
  tokenType: "mobile_access";
};

export type AdminAccessClaims = {
  sub: string;
  sessionId: string;
  roleCode: string;
  mfaVerified: boolean;
  tokenType: "admin_access" | "admin_mfa_challenge";
};

function mobileKey() {
  return new TextEncoder().encode(env.mobileJwtSecret);
}

function adminKey() {
  return new TextEncoder().encode(env.adminJwtSecret);
}

export async function signMobileAccessToken(
  claims: Omit<MobileAccessClaims, "tokenType">,
  expiresIn = "1h"
): Promise<string> {
  return new SignJWT({
    sessionId: claims.sessionId,
    tokenType: "mobile_access",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuer("pukurbondhu-api")
    .setAudience("pukurbondhu-mobile")
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(mobileKey());
}

export async function verifyMobileAccessToken(
  token: string
): Promise<MobileAccessClaims> {
  const { payload } = await jwtVerify(token, mobileKey(), {
    issuer: "pukurbondhu-api",
    audience: "pukurbondhu-mobile",
    algorithms: ["HS256"],
  });
  if (
    payload.tokenType !== "mobile_access" ||
    typeof payload.sub !== "string" ||
    typeof payload.sessionId !== "string"
  ) {
    throw new Error("Invalid mobile token claims");
  }
  return {
    sub: payload.sub,
    sessionId: payload.sessionId,
    tokenType: "mobile_access",
  };
}

export async function signAdminToken(
  claims: AdminAccessClaims,
  expiresIn = claims.tokenType === "admin_mfa_challenge" ? "5m" : "30m"
): Promise<string> {
  return new SignJWT({
    sessionId: claims.sessionId,
    roleCode: claims.roleCode,
    mfaVerified: claims.mfaVerified,
    tokenType: claims.tokenType,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuer("pukurbondhu-api")
    .setAudience("pukurbondhu-admin")
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(adminKey());
}

export async function verifyAdminToken(
  token: string
): Promise<AdminAccessClaims> {
  const { payload } = await jwtVerify(token, adminKey(), {
    issuer: "pukurbondhu-api",
    audience: "pukurbondhu-admin",
    algorithms: ["HS256"],
  });
  if (
    (payload.tokenType !== "admin_access" &&
      payload.tokenType !== "admin_mfa_challenge") ||
    typeof payload.sub !== "string" ||
    typeof payload.sessionId !== "string" ||
    typeof payload.roleCode !== "string" ||
    typeof payload.mfaVerified !== "boolean"
  ) {
    throw new Error("Invalid admin token claims");
  }
  return {
    sub: payload.sub,
    sessionId: payload.sessionId,
    roleCode: payload.roleCode,
    mfaVerified: payload.mfaVerified,
    tokenType: payload.tokenType,
  };
}
