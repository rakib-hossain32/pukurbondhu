import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  normalizeMetricPath,
  resolveRequestId,
} from "../src/common/middleware/request-context.js";
import { loadEnv } from "../src/config/env.js";
import { createBackendTestHarness, type TestHarness } from "./helpers/test-harness.js";

describe("AB-02 Configuration and Shared HTTP Infrastructure", () => {
  it("validates production-critical environment configuration", () => {
    expect(() => loadEnv({ NODE_ENV: "production" })).toThrow(/DATABASE_URL/);
    expect(() =>
      loadEnv({
        NODE_ENV: "test",
        APP_TIMEZONE: "Mars/Olympus_Mons",
      })
    ).toThrow(/APP_TIMEZONE/);
    expect(() =>
      loadEnv({
        NODE_ENV: "test",
        CORS_ALLOWED_ORIGINS: "not-a-valid-origin",
      })
    ).toThrow(/CORS_ALLOWED_ORIGINS/);

    const productionEnv = {
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/pukurbondhu",
      MOBILE_JWT_SECRET: "m".repeat(32),
      ADMIN_JWT_SECRET: "a".repeat(32),
      MFA_ENCRYPTION_KEY: "k".repeat(32),
      AUDIT_IP_SALT: "s".repeat(16),
      CORS_ALLOWED_ORIGINS:
        "https://admin.pukurbondhu.example, https://mobile.pukurbondhu.example",
    };
    expect(() =>
      loadEnv({ ...productionEnv, AUDIT_IP_SALT: undefined })
    ).toThrow(/AUDIT_IP_SALT/);
    expect(() =>
      loadEnv({ ...productionEnv, MFA_ENCRYPTION_KEY: "a".repeat(32) })
    ).toThrow(/MFA_ENCRYPTION_KEY/);

    const env = loadEnv(productionEnv);

    expect(env.isProduction).toBe(true);
    expect(env.corsAllowedOrigins).toEqual([
      "https://admin.pukurbondhu.example",
      "https://mobile.pukurbondhu.example",
    ]);
  });

  it("sanitizes caller request IDs and normalizes metric paths", () => {
    expect(resolveRequestId("ab02-trace-123", () => "generated")).toBe(
      "ab02-trace-123"
    );
    expect(resolveRequestId("bad id with spaces", () => "generated")).toBe(
      "generated"
    );
    expect(resolveRequestId(undefined, () => "generated")).toBe("generated");
    expect(
      normalizeMetricPath(
        "/api/v1/farms/11111111-1111-1111-1111-111111111111/ponds"
      )
    ).toBe("/api/v1/farms/:id/ponds");
  });
});

describe("AB-02 Request Correlation, Error Mapping, CORS and Telemetry", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createBackendTestHarness();
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("propagates valid request IDs, replaces invalid ones and persists request metrics", async () => {
    const valid = await request(h.app)
      .get("/api/v1/health")
      .set("x-request-id", "ab02-valid-trace")
      .expect(200);

    expect(valid.headers["x-request-id"]).toBe("ab02-valid-trace");
    expect(valid.body.requestId).toBe("ab02-valid-trace");

    const invalid = await request(h.app)
      .get("/api/v1/health")
      .set("x-request-id", "invalid id with spaces")
      .expect(200);

    const generatedId = invalid.headers["x-request-id"] as string;
    expect(generatedId).toMatch(/^[0-9a-f-]{36}$/);
    expect(generatedId).not.toBe("invalid id with spaces");
    expect(invalid.body.requestId).toBe(generatedId);

    let metric: Awaited<
      ReturnType<typeof h.prisma.apiRequestMetricLog.findFirst>
    > = null;
    for (let attempt = 0; attempt < 20 && !metric; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      metric = await h.prisma.apiRequestMetricLog.findFirst({
        where: { pathPattern: "/api/v1/health" },
      });
    }

    expect(metric?.routeGroup).toBe("mobile");
    expect(metric?.source).toBe("MOBILE");
  });

  it("maps malformed and oversized JSON to explicit client errors with correlation IDs", async () => {
    const malformed = await request(h.app)
      .post("/api/v1/auth/request-otp")
      .set("Content-Type", "application/json")
      .set("x-request-id", "ab02-malformed-json")
      .send('{"phone":"+8801711000001","purpose":');

    expect(malformed.status).toBe(400);
    expect(malformed.body.code).toBe("INVALID_JSON");
    expect(malformed.body.requestId).toBe("ab02-malformed-json");
    expect(malformed.headers["x-request-id"]).toBe("ab02-malformed-json");

    const oversizedBody = JSON.stringify({
      email: "oversized@pukurbondhu.test",
      password: "x".repeat(1_100_000),
    });
    const oversized = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .set("Content-Type", "application/json")
      .set("x-request-id", "ab02-oversized-json")
      .send(oversizedBody);

    expect(oversized.status).toBe(413);
    expect(oversized.body.code).toBe("PAYLOAD_TOO_LARGE");
    expect(oversized.body.requestId).toBe("ab02-oversized-json");
  });

  it("maps disallowed CORS origins to a controlled forbidden error", async () => {
    const response = await request(h.app)
      .get("/api/v1/health")
      .set("Origin", "https://not-allowed.pukurbondhu.invalid")
      .expect(403);

    expect(response.body.code).toBe("CORS_ORIGIN_DENIED");
    expect(response.body.requestId).toBeTruthy();
    expect(response.headers["x-request-id"]).toBe(response.body.requestId);
  });
});
