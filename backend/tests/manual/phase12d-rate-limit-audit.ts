import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  AuditRecorder,
  api,
  objectOf,
  stringOf,
} from "./phase12d-audit-helpers.js";

async function main(): Promise<void> {
  process.env.NODE_ENV = "test";
  const { createBackendTestHarness } = await import(
    "../helpers/test-harness.js"
  );
  const audit = new AuditRecorder();
  const h = await createBackendTestHarness();

  try {
    const statuses: number[] = [];
    for (let attempt = 1; attempt <= 61; attempt += 1) {
      const response = await api(
        h.app,
        "POST",
        "/api/v1/admin/auth/login",
        {
          body: {
            email: `phase12d-rate-${attempt}@pukurbondhu.test`,
            password: "WrongPassword123!",
          },
        }
      );
      statuses.push(response.status);
      if (attempt === 61) {
        const rateLimitedCode = stringOf(objectOf(response.body).code) ?? "";
        const first60Status = statuses.slice(0, 60);
        audit.check({
          id: "RATE-01",
          section: "1. Authentication",
          name: "Admin login rate limiter rejects the 61st attempt in NODE_ENV=test",
          expected:
            "Attempts 1-60 -> HTTP 401; attempt 61 -> HTTP 429 RATE_LIMITED",
          actual: `first60All401=${first60Status.every(
            (status) => status === 401
          )} attempt61=${response.status} code=${rateLimitedCode || "none"}`,
          pass:
            first60Status.every((status) => status === 401) &&
            response.status === 429 &&
            rateLimitedCode === "RATE_LIMITED",
          evidence: {
            totalAttempts: statuses.length,
            first60All401: first60Status.every((status) => status === 401),
            attempt61Status: response.status,
            attempt61Code: rateLimitedCode || null,
            testEnvironmentLimit: 60,
            productionLimitFromSource: 15,
            windowMinutesFromSource: 15,
            store: "express-rate-limit default in-memory MemoryStore",
          },
        });
      }
    }
  } catch (error) {
    audit.add({
      id: "INFRA-RATE-LIMIT",
      section: "1. Authentication",
      name: "Rate-limit audit completed without infrastructure errors",
      expected: "Suite runs to completion",
      actual: error instanceof Error ? error.message : String(error),
      pass: false,
      severity: "High",
    });
    process.exitCode = 2;
  } finally {
    await h.cleanup();
  }

  const summary = audit.summary();
  audit.printFailures();
  console.log(
    `SUMMARY rate-limit total=${summary.total} passed=${summary.passed} failed=${summary.failed} critical=${summary.critical} high=${summary.high} medium=${summary.medium} low=${summary.low}`
  );
  const outputPath =
    process.env.PB_AUDIT_OUTPUT ??
    path.join(os.tmpdir(), "pb_phase12d_rate-limit.json");
  fs.writeFileSync(
    outputPath,
    JSON.stringify(
      {
        suite: "rate-limit",
        generatedAt: new Date().toISOString(),
        summary,
        outcomes: audit.outcomes,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`REPORT ${outputPath}`);
}

void main();
