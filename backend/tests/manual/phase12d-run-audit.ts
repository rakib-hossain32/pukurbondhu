import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AuditRecorder } from "./phase12d-audit-helpers.js";
import {
  createFarmerWithFarm,
  createFiveAdmins,
} from "./phase12d-audit-fixtures.js";

type AuditSuite = "auth" | "api" | "rbac" | "operations";

const VALID_SUITES: readonly AuditSuite[] = [
  "auth",
  "api",
  "rbac",
  "operations",
];

async function runAuthSuite(audit: AuditRecorder): Promise<void> {
  process.env.NODE_ENV = "test";
  const { createBackendTestHarness } = await import(
    "../helpers/test-harness.js"
  );
  const h = await createBackendTestHarness();
  try {
    const admins = await createFiveAdmins(h, "Phase12dAuth");
    const farmerA = await createFarmerWithFarm(h, {
      phone: "+8801712000101",
      displayNameEn: "Auth Audit Farmer",
      farmNameEn: "Auth Audit Farm",
      districtBn: "ঢাকা",
      upazilaBn: "সাভার",
      withPond: true,
    });
    const { runAuthAudit } = await import("./phase12d-auth-audit.js");
    await runAuthAudit({ h, admins, farmerA, audit });
  } finally {
    await h.cleanup();
  }
}

async function runApiSuite(audit: AuditRecorder): Promise<void> {
  process.env.NODE_ENV = "test";
  const { createBackendTestHarness } = await import(
    "../helpers/test-harness.js"
  );
  const h = await createBackendTestHarness();
  try {
    const admins = await createFiveAdmins(h, "Phase12dApi");
    const farmerA = await createFarmerWithFarm(h, {
      phone: "+8801712000102",
      displayNameEn: "API Audit Farmer A",
      farmNameEn: "API Audit Farm A",
      districtBn: "ঢাকা",
      upazilaBn: "সাভার",
      withPond: true,
    });
    const farmerB = await createFarmerWithFarm(h, {
      phone: "+8801712000103",
      displayNameEn: "API Audit Farmer B",
      farmNameEn: "API Audit Farm B",
      districtBn: "চট্টগ্রাম",
      upazilaBn: "পটিয়া",
      withPond: true,
    });
    const { runApiSecurityAudit } = await import(
      "./phase12d-api-security-audit.js"
    );
    await runApiSecurityAudit({ h, admins, farmerA, farmerB, audit });
  } finally {
    await h.cleanup();
  }
}

async function runSelectedSuite(
  suite: AuditSuite,
  audit: AuditRecorder
): Promise<void> {
  if (suite === "auth") {
    await runAuthSuite(audit);
    return;
  }
  if (suite === "api") {
    await runApiSuite(audit);
    return;
  }
  if (suite === "rbac") {
    const { runRbacMatrixAudit } = await import(
      "./phase12d-rbac-matrix-audit.js"
    );
    await runRbacMatrixAudit(audit);
    return;
  }
  const { runOperationsPrivacyAudit } = await import(
    "./phase12d-operations-privacy-audit.js"
  );
  await runOperationsPrivacyAudit(audit);
}

async function main(): Promise<void> {
  const requestedSuite = process.argv[2] ?? "";
  if (!VALID_SUITES.includes(requestedSuite as AuditSuite)) {
    console.error(
      `Usage: node --import tsx tests/manual/phase12d-run-audit.ts <${VALID_SUITES.join("|")}> [--strict]`
    );
    process.exitCode = 2;
    return;
  }

  process.env.NODE_ENV = "test";
  const suite = requestedSuite as AuditSuite;
  const audit = new AuditRecorder();

  try {
    await runSelectedSuite(suite, audit);
  } catch (error) {
    audit.add({
      id: `INFRA-${suite.toUpperCase()}`,
      section: "Infrastructure",
      name: `Audit suite ${suite} completed without infrastructure errors`,
      expected: "Suite runs to completion",
      actual: error instanceof Error ? error.message : String(error),
      pass: false,
      severity: "High",
    });
    process.exitCode = 2;
  }

  const summary = audit.summary();
  audit.printFailures();
  console.log(
    `SUMMARY ${suite} total=${summary.total} passed=${summary.passed} failed=${summary.failed} critical=${summary.critical} high=${summary.high} medium=${summary.medium} low=${summary.low}`
  );
  const outputPath =
    process.env.PB_AUDIT_OUTPUT ??
    path.join(os.tmpdir(), `pb_phase12d_${suite}.json`);
  fs.writeFileSync(
    outputPath,
    JSON.stringify(
      {
        suite,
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

  if (process.argv.includes("--strict") && summary.failed > 0) {
    process.exitCode = 1;
  }
}

void main();
