import type { Express } from "express";
import { Secret, TOTP } from "otpauth";
import request from "supertest";

export type AuditSeverity = "Critical" | "High" | "Medium" | "Low";
export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export type AuditOutcome = {
  id: string;
  section: string;
  name: string;
  expected: string;
  actual: string;
  pass: boolean;
  severity?: AuditSeverity;
  evidence?: Record<string, unknown>;
};

export type ApiResult = {
  status: number;
  body: unknown;
  text: string;
  headers: Record<string, unknown>;
};

export class AuditRecorder {
  readonly outcomes: AuditOutcome[] = [];

  add(outcome: AuditOutcome): void {
    this.outcomes.push(outcome);
  }

  check(params: {
    id: string;
    section: string;
    name: string;
    expected: string;
    actual: string;
    pass: boolean;
    severity?: AuditSeverity;
    evidence?: Record<string, unknown>;
  }): void {
    this.add(params);
  }

  summary() {
    const failed = this.outcomes.filter((item) => !item.pass);
    return {
      total: this.outcomes.length,
      passed: this.outcomes.length - failed.length,
      failed: failed.length,
      critical: failed.filter((item) => item.severity === "Critical").length,
      high: failed.filter((item) => item.severity === "High").length,
      medium: failed.filter((item) => item.severity === "Medium").length,
      low: failed.filter((item) => item.severity === "Low").length,
      infrastructureErrors: this.outcomes.filter(
        (item) => item.id.startsWith("INFRA-") && !item.pass
      ).length,
    };
  }

  printFailures(): void {
    const failures = this.outcomes.filter((item) => !item.pass);
    for (const failure of failures) {
      const severity = failure.severity ?? "Unclassified";
      console.log(
        `FAIL | ${failure.id} | ${severity} | ${failure.name} | expected=${failure.expected} | actual=${failure.actual}`
      );
    }
  }
}

export async function api(
  app: Express,
  method: HttpMethod,
  path: string,
  options: {
    token?: string;
    body?: unknown;
    rawBody?: string;
    headers?: Record<string, string>;
  } = {}
): Promise<ApiResult> {
  const verb = method.toLowerCase() as "get" | "post" | "patch" | "put" | "delete";
  let req = request(app)[verb](path);
  if (options.token !== undefined) {
    req = req.set("Authorization", `Bearer ${options.token}`);
  }
  if (options.headers) {
    for (const [key, value] of Object.entries(options.headers)) {
      req = req.set(key, value);
    }
  }
  if (options.rawBody !== undefined) {
    req = req.set("Content-Type", "application/json").send(options.rawBody);
  } else if (options.body !== undefined) {
    req = req.send(options.body as object);
  }
  const response = await req;
  return {
    status: response.status,
    body: response.body as unknown,
    text: typeof response.text === "string" ? response.text : "",
    headers: response.headers as Record<string, unknown>,
  };
}

export function objectOf(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function arrayOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function stringOf(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function numberOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function booleanOf(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

export function codeOf(response: ApiResult): string {
  return stringOf(objectOf(response.body).code) ?? "";
}

export function describeResponse(response: ApiResult): string {
  const code = codeOf(response);
  return code ? `HTTP ${response.status} ${code}` : `HTTP ${response.status}`;
}

export function jsonText(value: unknown): string {
  return JSON.stringify(value) ?? "";
}

export function currentTotp(secretBase32: string): string {
  const totp = new TOTP({
    issuer: "PukurBondhu Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  });
  return totp.generate();
}

export function hasForbiddenField(
  value: unknown,
  forbiddenKeys: readonly string[]
): boolean {
  if (value === null || value === undefined) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenField(item, forbiddenKeys));
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const [key, child] of Object.entries(record)) {
      if (forbiddenKeys.includes(key)) {
        return true;
      }
      if (hasForbiddenField(child, forbiddenKeys)) {
        return true;
      }
    }
  }
  return false;
}
