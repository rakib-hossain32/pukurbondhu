import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { Secret, TOTP } from "otpauth";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AdminRoleCode } from "../generated/prisma/client.js";
import { createApp } from "../src/app.js";
import { hashPassword } from "../src/common/security/crypto.js";
import { ADMIN_PERMISSIONS } from "../src/database/seed-rbac.js";
import { setTestOtpSink } from "../src/modules/auth/auth.routes.js";
import {
  createBackendTestHarness,
  type TestHarness,
} from "./helpers/test-harness.js";

const PASSWORD = "Ab12ContractPass123!";

const EXPECTED_IDEMPOTENT_ROUTES = [
  "POST /api/v1/farms",
  "PATCH /api/v1/admin/subscriptions/{farmId}",
  "POST /api/v1/admin/billing/plans",
  "PATCH /api/v1/admin/billing/plans/{code}",
  "POST /api/v1/admin/billing/plans/{code}/prices",
  "POST /api/v1/admin/billing/invoices",
  "POST /api/v1/admin/billing/invoices/{invoiceId}/void",
  "POST /api/v1/admin/billing/invoices/{invoiceId}/payment-attempts",
  "POST /api/v1/admin/billing/invoices/{invoiceId}/payments",
  "POST /api/v1/admin/billing/invoices/{invoiceId}/refunds",
  "PATCH /api/v1/admin/billing/payment-attempts/{attemptId}",
  "POST /api/v1/admin/billing/refunds/{refundId}/approve",
  "POST /api/v1/admin/billing/refunds/{refundId}/reject",
  "POST /api/v1/admin/billing/refunds/{refundId}/execute",
  "POST /api/v1/admin/billing/reconciliation/events",
  "POST /api/v1/admin/billing/reconciliation/events/{eventId}/match",
  "POST /api/v1/admin/content/campaigns/{campaignId}/dispatch",
  "POST /api/v1/cycles/{cycleId}/feed-logs",
  "POST /api/v1/cycles/{cycleId}/expenses",
] as const;

const EXPECTED_PAGINATED_ROUTES = [
  "GET /api/v1/admin/users",
  "GET /api/v1/admin/users/{userId}/activity",
  "GET /api/v1/admin/farms",
  "GET /api/v1/admin/farms/{farmId}/activity",
  "GET /api/v1/admin/subscriptions",
  "GET /api/v1/admin/subscriptions/{farmId}/events",
  "GET /api/v1/admin/billing/invoices",
  "GET /api/v1/admin/billing/payments",
  "GET /api/v1/admin/billing/refunds",
  "GET /api/v1/admin/billing/reconciliation/events",
  "GET /api/v1/admin/content/campaigns/{campaignId}/deliveries",
  "GET /api/v1/admin/support/tickets",
  "GET /api/v1/admin/staff/security-events",
  "GET /api/v1/admin/audit-logs",
] as const;

type JsonObject = { [key: string]: unknown };

interface SchemaObject extends JsonObject {
  $ref?: string;
  type?: string | string[];
  properties?: Record<string, SchemaObject>;
  required?: string[];
  anyOf?: SchemaObject[];
  allOf?: SchemaObject[];
  enum?: unknown[];
  description?: string;
}

interface OpenApiResponse {
  description?: string;
  content?: { "application/json"?: { schema?: SchemaObject } };
  [key: string]: unknown;
}

interface OpenApiParameter {
  name: string;
  in: string;
  required?: boolean;
  schema?: SchemaObject;
}

interface OpenApiOperation {
  operationId: string;
  tags: string[];
  security: unknown[];
  responses: Record<string, OpenApiResponse>;
  requestBody?: {
    required?: boolean;
    content?: { "application/json"?: { schema?: SchemaObject } };
  };
  parameters?: OpenApiParameter[];
  "x-permissions"?: string[];
  "x-permissions-dynamic"?: string[];
  "x-step-up"?: boolean;
  "x-idempotency"?: {
    mechanism: string;
    header: string;
    conflictStatus: number;
    note?: string;
  };
  "x-pagination"?: {
    pageParam: string;
    pageSizeParam: string;
    responseFields: string[];
  };
  "x-rate-limit"?: unknown;
  "x-request-id"?: unknown;
  [key: string]: unknown;
}

interface OpenApiDocument {
  paths: Record<string, Record<string, OpenApiOperation>>;
  components: {
    schemas: Record<string, SchemaObject>;
    responses: Record<string, unknown>;
    securitySchemes: Record<string, unknown>;
  };
  [key: string]: unknown;
}

interface RouteHandlerLayer {
  name?: string;
  handle?: unknown;
}

interface ExpressRoute {
  rawPath?: unknown;
  path?: unknown;
  methods?: Record<string, boolean>;
  stack?: RouteHandlerLayer[];
}

interface ExpressLayer {
  name?: string;
  route?: ExpressRoute;
  handle?: { stack?: ExpressLayer[] };
  rawPath?: unknown;
  mountpath?: unknown;
  path?: unknown;
}

interface ExpressAppLike {
  router?: { stack?: ExpressLayer[] };
  _router?: { stack?: ExpressLayer[] };
}

interface MountedRoute {
  method: string;
  path: string;
  handlerSources: string[];
}

type AdminActor = Awaited<
  ReturnType<TestHarness["createAndAuthenticateAdmin"]>
>;

const openApi = JSON.parse(
  fs.readFileSync(new URL("../docs/openapi.json", import.meta.url), "utf8")
) as unknown as OpenApiDocument;

function normalizeRoutePath(routePath: string): string {
  let normalized = routePath
    .replace(/:([A-Za-z0-9_]+)/g, "{$1}")
    .replace(/\/{2,}/g, "/");
  if (normalized.length > 1) normalized = normalized.replace(/\/+$/, "");
  return normalized || "/";
}

function handlerSource(handle: unknown): string {
  return typeof handle === "function" ? handle.toString() : "";
}

function collectMountedRoutes(app: ExpressAppLike): MountedRoute[] {
  const routes: MountedRoute[] = [];
  const visit = (stack: ExpressLayer[] | undefined, mountPath: string): void => {
    for (const layer of stack ?? []) {
      if (layer.route) {
        const rawPath =
          typeof layer.route.rawPath === "string"
            ? layer.route.rawPath
            : typeof layer.route.path === "string"
              ? layer.route.path
              : "/";
        const path = normalizeRoutePath(
          `${mountPath}${rawPath === "/" ? "" : rawPath}`
        );
        const methods = Object.entries(layer.route.methods ?? {})
          .filter(([, enabled]) => enabled === true)
          .map(([method]) => method.toUpperCase());
        const handlerSources = (layer.route.stack ?? []).map((handler) =>
          handlerSource(handler.handle)
        );
        for (const method of methods) {
          routes.push({ method, path, handlerSources });
        }
        continue;
      }
      if (layer.name === "router" && Array.isArray(layer.handle?.stack)) {
        const rawMount =
          typeof layer.rawPath === "string"
            ? layer.rawPath
            : typeof layer.mountpath === "string"
              ? layer.mountpath
              : typeof layer.path === "string"
                ? layer.path
                : "";
        visit(layer.handle.stack, rawMount.replace(/\/+$/, ""));
      }
    }
  };
  visit(app.router?.stack ?? app._router?.stack, "");
  return routes;
}

function opKey(method: string, path: string): string {
  return `${method.toUpperCase()} ${path}`;
}

function getOperation(
  document: OpenApiDocument,
  method: string,
  path: string
): OpenApiOperation {
  const operation = document.paths[path]?.[method.toLowerCase()];
  if (!operation) {
    throw new Error(`Missing OpenAPI operation ${opKey(method, path)}`);
  }
  return operation;
}

function getDocumentedOperations(
  document: OpenApiDocument
): Array<{ method: string; path: string; op: OpenApiOperation }> {
  const operations: Array<{
    method: string;
    path: string;
    op: OpenApiOperation;
  }> = [];
  for (const [path, methods] of Object.entries(document.paths)) {
    for (const [method, op] of Object.entries(methods)) {
      operations.push({ method: method.toUpperCase(), path, op });
    }
  }
  return operations;
}

function getSuccessSchema(op: OpenApiOperation): SchemaObject {
  for (const [status, response] of Object.entries(op.responses)) {
    if (!status.startsWith("2")) continue;
    const schema = response.content?.["application/json"]?.schema;
    if (schema) return schema;
  }
  throw new Error(`Missing 2xx JSON response schema for ${op.operationId}`);
}

function collectRefs(value: unknown, refs: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, refs);
    return refs;
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value as JsonObject)) {
      if (key === "$ref" && typeof child === "string") refs.push(child);
      else collectRefs(child, refs);
    }
  }
  return refs;
}

function resolveRef(document: unknown, ref: string): unknown {
  if (!ref.startsWith("#/")) return undefined;
  let current: unknown = document;
  for (const rawPart of ref.slice(2).split("/")) {
    const part = rawPart.replace(/~1/g, "/").replace(/~0/g, "~");
    if (!current || typeof current !== "object") return undefined;
    current = (current as JsonObject)[part];
  }
  return current;
}

function containsKey(value: unknown, target: string): boolean {
  if (Array.isArray(value)) {
    return value.some((item) => containsKey(item, target));
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value as JsonObject)) {
      if (key === target || containsKey(child, target)) return true;
    }
  }
  return false;
}

function collectEmptyAnyOfMembers(
  value: unknown,
  path = "$",
  result: string[] = []
): string[] {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      collectEmptyAnyOfMembers(item, `${path}[${index}]`, result);
    });
    return result;
  }
  if (!value || typeof value !== "object") return result;
  const record = value as JsonObject;
  if (Array.isArray(record.anyOf)) {
    record.anyOf.forEach((member, index) => {
      if (
        member &&
        typeof member === "object" &&
        Object.keys(member as JsonObject).length === 0
      ) {
        result.push(`${path}.anyOf[${index}]`);
      }
    });
  }
  for (const [key, child] of Object.entries(record)) {
    collectEmptyAnyOfMembers(child, `${path}.${key}`, result);
  }
  return result;
}

function schemaHasRequestId(schema: SchemaObject | undefined): boolean {
  if (!schema) return false;
  if (schema.properties && "requestId" in schema.properties) return true;
  if (Array.isArray(schema.allOf)) {
    return schema.allOf.some((member) => schemaHasRequestId(member));
  }
  return false;
}

function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

function expectRequestId(response: request.Response): string {
  const header = response.headers["x-request-id"];
  expect(typeof header).toBe("string");
  expect(response.body.requestId).toBe(header);
  return header as string;
}

let phoneSequence = 0;

function nextPhone(): string {
  phoneSequence += 1;
  return `+88016${String(phoneSequence).padStart(8, "0")}`;
}

describe("AB-12 OpenAPI contract and mounted route parity", () => {
  const documentedOperations = getDocumentedOperations(openApi);
  const mountedRoutes = collectMountedRoutes(
    createApp() as unknown as ExpressAppLike
  );
  const documentedKeys = documentedOperations
    .map((entry) => opKey(entry.method, entry.path))
    .sort();
  const mountedKeys = mountedRoutes
    .map((route) => opKey(route.method, route.path))
    .sort();

  it("matches every mounted Express operation without inventing endpoints", () => {
    expect(mountedKeys).toHaveLength(158);
    expect(documentedKeys).toEqual(mountedKeys);
    expect(new Set(documentedKeys).size).toBe(documentedKeys.length);
    expect(
      documentedKeys.filter((key) => key.includes(" /api/v1/admin/"))
    ).toHaveLength(108);
    expect(
      documentedKeys.filter((key) => !key.includes(" /api/v1/admin/"))
    ).toHaveLength(50);
    expect(
      Object.keys(openApi.paths).filter((path) => !path.startsWith("/api/v1"))
    ).toEqual([]);
  });

  it("documents health endpoints, rate-limit placement and readiness semantics", () => {
    const healthPaths = Object.keys(openApi.paths)
      .filter((path) => path.startsWith("/api/v1/health"))
      .sort();
    expect(healthPaths).toEqual([
      "/api/v1/health",
      "/api/v1/health/live",
      "/api/v1/health/ready",
    ]);
    expect(
      Object.keys(openApi.paths).filter((path) => path.startsWith("/health"))
    ).toEqual([]);

    for (const path of healthPaths) {
      const operation = getOperation(openApi, "GET", path);
      expect(operation["x-rate-limit"]).toBeUndefined();
      expect(operation.security).toEqual([]);
    }

    const ready = getOperation(openApi, "GET", "/api/v1/health/ready");
    expect(ready.responses["200"]).toBeDefined();
    expect(ready.responses["503"]).toBeDefined();
    expect(
      ready.responses["503"]?.content?.["application/json"]?.schema
    ).toEqual(ready.responses["200"]?.content?.["application/json"]?.schema);
  });

  it("keeps operation ids, tags, security, responses and request correlation consistent", () => {
    const operationIds = new Set<string>();
    for (const { method, path, op } of documentedOperations) {
      expect(op.operationId).toBeTruthy();
      expect(
        operationIds.has(op.operationId),
        `duplicate operationId ${op.operationId}`
      ).toBe(false);
      operationIds.add(op.operationId);
      expect(Array.isArray(op.tags) && op.tags.length > 0).toBe(true);
      expect(Array.isArray(op.security)).toBe(true);
      expect(Object.keys(op.responses).length).toBeGreaterThan(0);
      expect(op["x-request-id"]).toBeDefined();

      if (!(method === "POST" && path === "/api/v1/cycles/{cycleId}/feed-logs")) {
        expect(
          schemaHasRequestId(getSuccessSchema(op)),
          `missing requestId in ${opKey(method, path)}`
        ).toBe(true);
      }
    }
  });

  it("contains only resolvable references and no unsupported schema keywords", () => {
    const refs = collectRefs(openApi);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(resolveRef(openApi, ref), `unresolved $ref ${ref}`).toBeDefined();
    }
    expect(containsKey(openApi, "nullable")).toBe(false);
    expect(containsKey(openApi, "$schema")).toBe(false);
    expect(containsKey(openApi, "totalPages")).toBe(false);
  });

  it("documents corrected auth, health and DTO serialization contracts", () => {
    for (const path of [
      "/api/v1/admin/auth/mfa/enroll",
      "/api/v1/admin/auth/mfa/verify",
    ]) {
      const operation = getOperation(openApi, "POST", path);
      expect(operation.security).toEqual([{ adminMfaChallenge: [] }]);
      expect(operation.responses["401"]).toBeDefined();
    }

    expect(
      getOperation(openApi, "POST", "/api/v1/admin/auth/login").responses["401"]
    ).toBeDefined();
    expect(
      getOperation(openApi, "POST", "/api/v1/auth/verify-otp").responses["401"]
    ).toBeDefined();
    expect(
      getOperation(openApi, "POST", "/api/v1/auth/refresh").responses["401"]
    ).toBeDefined();
    expect(
      getOperation(openApi, "POST", "/api/v1/auth/request-otp").responses["401"]
    ).toBeUndefined();

    for (const path of [
      "/api/v1/health",
      "/api/v1/health/live",
      "/api/v1/health/ready",
    ]) {
      const responses = getOperation(openApi, "GET", path).responses;
      for (const status of ["404", "409", "422", "429"]) {
        expect(responses[status], `${path} should not document ${status}`).toBeUndefined();
      }
    }

    const species = openApi.components.schemas.AdminSpeciesDto;
    for (const field of [
      "referencePhMin",
      "referencePhMax",
      "referenceDoMinMgL",
    ]) {
      expect(species?.properties?.[field]?.anyOf).toEqual([
        { type: "string" },
        { type: "null" },
      ]);
    }

    const pond = openApi.components.schemas.PondDto;
    expect(pond?.properties?.areaValue).toEqual({ type: "string" });
    expect(pond?.properties?.areaDecimal).toEqual({ type: "string" });
    expect(pond?.properties?.waterDepthFt?.anyOf).toEqual([
      { type: "string" },
      { type: "null" },
    ]);

    const monitoring = openApi.components.schemas.AdminMonitoringOverviewDto;
    const expectedConfiguration = {
      type: "string",
      enum: ["CONFIGURED", "NOT_CONFIGURED"],
    };
    expect(
      monitoring?.properties?.storageUsage?.properties?.objectStorageProvider
    ).toEqual(expectedConfiguration);
    for (const provider of [
      "smsOtp",
      "objectStorage",
      "fcm",
      "sentry",
      "playVitals",
      "cloudBackup",
    ]) {
      expect(
        monitoring?.properties?.integrationHealth?.properties?.providers
          ?.properties?.[provider]?.properties?.status
      ).toEqual(expectedConfiguration);
    }
    expect(
      monitoring?.properties?.notificationDelivery?.properties?.pushProvider
        ?.properties?.status
    ).toEqual(expectedConfiguration);
    expect(
      monitoring?.properties?.systemErrors?.properties?.errorTracking?.properties
        ?.status
    ).toEqual(expectedConfiguration);
    expect(
      monitoring?.properties?.crashFreeSessions?.properties?.status
    ).toEqual(expectedConfiguration);
    expect(
      monitoring?.properties?.androidAnr?.properties?.status
    ).toEqual(expectedConfiguration);

    const syncChanges =
      openApi.components.schemas.SyncPullResponseDto?.properties?.changes
        ?.properties;
    expect(syncChanges?.ponds?.items).toEqual({
      $ref: "#/components/schemas/PondDto",
    });
    expect(syncChanges?.cycles?.items).toEqual({
      $ref: "#/components/schemas/CultureCycleDto",
    });
    expect(syncChanges?.feedLogs?.items).toEqual({
      type: "object",
      additionalProperties: true,
    });
    expect(syncChanges?.expenses?.items).toEqual({
      $ref: "#/components/schemas/ExpenseDto",
    });
    expect(syncChanges?.sales?.items).toEqual({
      $ref: "#/components/schemas/SaleDto",
    });

    expect(collectEmptyAnyOfMembers(openApi)).toEqual([]);
  });

  it("documents valid static and dynamic RBAC permissions", () => {
    const validPermissions = new Set<string>(
      ADMIN_PERMISSIONS.map((permission) => permission.code)
    );
    for (const { method, path, op } of documentedOperations) {
      for (const permission of [
        ...(op["x-permissions"] ?? []),
        ...(op["x-permissions-dynamic"] ?? []),
      ]) {
        expect(
          validPermissions.has(permission),
          `unknown permission ${permission} on ${opKey(method, path)}`
        ).toBe(true);
      }
    }

    expect(
      getOperation(openApi, "PATCH", "/api/v1/admin/users/{userId}/status")[
        "x-permissions-dynamic"
      ]
    ).toEqual(["platform.users.restore", "platform.users.suspend"]);
    expect(
      getOperation(openApi, "PATCH", "/api/v1/admin/support/tickets/{ticketId}")[
        "x-permissions-dynamic"
      ]
    ).toEqual([
      "platform.support.tickets.assign",
      "platform.support.tickets.update",
    ]);
    expect(
      getOperation(
        openApi,
        "POST",
        "/api/v1/admin/support/tickets/{ticketId}/messages"
      )["x-permissions-dynamic"]
    ).toEqual([
      "platform.support.tickets.notes",
      "platform.support.tickets.reply",
    ]);

    const inspect = getOperation(
      openApi,
      "GET",
      "/api/v1/admin/farms/{farmId}/support-inspect"
    );
    expect(inspect["x-requires-support-grant"]).toBe(true);
    expect(inspect["x-support-reason-header"]).toBe("x-support-reason");
    expect(
      inspect.parameters?.find(
        (parameter) =>
          parameter.name === "x-support-reason" && parameter.in === "header"
      )?.required
    ).toBe(true);
  });

  it("keeps step-up metadata synchronized with mounted route handlers", () => {
    const runtimeStepUp = mountedRoutes
      .filter((route) =>
        route.handlerSources.some((source) =>
          source.includes("ADMIN_STEP_UP_REQUIRED")
        )
      )
      .map((route) => opKey(route.method, route.path))
      .sort();
    const documentedStepUp = documentedOperations
      .filter((entry) => entry.op["x-step-up"] === true)
      .map((entry) => opKey(entry.method, entry.path))
      .sort();
    expect(documentedStepUp).toEqual(runtimeStepUp);
    expect(documentedStepUp.length).toBeGreaterThan(0);
  });

  it("documents idempotency and pagination only where implemented", () => {
    const idempotent = documentedOperations
      .filter((entry) => entry.op["x-idempotency"])
      .map((entry) => opKey(entry.method, entry.path))
      .sort();
    expect(idempotent).toEqual([...EXPECTED_IDEMPOTENT_ROUTES].sort());

    const paginatedEntries = documentedOperations.filter(
      (entry) => entry.op["x-pagination"]
    );
    expect(
      paginatedEntries
        .map((entry) => opKey(entry.method, entry.path))
        .sort()
    ).toEqual([...EXPECTED_PAGINATED_ROUTES].sort());

    for (const { op } of paginatedEntries) {
      const parameters = op.parameters ?? [];
      expect(
        parameters.some(
          (parameter) => parameter.name === "page" && parameter.in === "query"
        )
      ).toBe(true);
      expect(
        parameters.some(
          (parameter) =>
            parameter.name === "pageSize" && parameter.in === "query"
        )
      ).toBe(true);
      expect(
        parameters.some(
          (parameter) => parameter.name === "limit" && parameter.in === "query"
        )
      ).toBe(false);
      expect(op["x-pagination"]?.responseFields).toEqual([
        "total",
        "page",
        "pageSize",
      ]);
    }
  });

  it("documents accurate cycle metrics, feed-log, deletion and payment schemas", () => {
    const feedLog = openApi.components.schemas.FeedLogCreatedDto;
    expect(feedLog).toBeDefined();
    expect(feedLog?.properties).not.toHaveProperty("requestId");
    expect(
      getSuccessSchema(
        getOperation(openApi, "POST", "/api/v1/cycles/{cycleId}/feed-logs")
      )
    ).toEqual({ $ref: "#/components/schemas/FeedLogCreatedDto" });

    const production =
      openApi.components.schemas.CycleSummaryResponseDto?.properties?.production;
    expect(production?.required).toEqual([
      "survivingCount",
      "survivalRatePct",
      "estimatedStandingBiomassKg",
      "adjustedBiomassGainKg",
      "apparentFcr",
    ]);
    expect(production?.properties).not.toHaveProperty("isEstimated");
    for (const metric of [
      "survivalRatePct",
      "estimatedStandingBiomassKg",
      "apparentFcr",
    ]) {
      const variants = production?.properties?.[metric]?.anyOf;
      expect(variants).toHaveLength(2);
      expect(variants?.[0]?.properties?.status?.enum).toEqual(["ESTIMATED"]);
      expect(variants?.[0]?.properties?.value?.type).toBe("number");
      expect(variants?.[1]?.properties?.status?.enum).toEqual([
        "INSUFFICIENT_DATA",
      ]);
      expect(variants?.[1]?.properties?.value?.type).toBe("null");
    }
    expect(
      production?.properties?.adjustedBiomassGainKg?.anyOf
    ).toEqual([{ type: "number" }, { type: "null" }]);

    const deleteAccount =
      openApi.components.schemas.DeleteAccountResponseDto;
    expect(deleteAccount?.required).toEqual(["deletionRequestId", "status"]);
    expect(deleteAccount?.properties?.scheduledEraseAt?.type).toBe("string");

    expect(
      openApi.components.schemas.AdminRecordPaymentSchema
    ).toBeDefined();
    expect(
      openApi.components.schemas.MobileRecordPaymentSchema
    ).toBeDefined();
    expect(openApi.components.schemas.RecordPaymentSchema).toBeUndefined();
    expect(
      getOperation(
        openApi,
        "POST",
        "/api/v1/admin/billing/invoices/{invoiceId}/payments"
      ).requestBody?.content?.["application/json"]?.schema
    ).toEqual({ $ref: "#/components/schemas/AdminRecordPaymentSchema" });
    expect(
      getOperation(openApi, "POST", "/api/v1/sales/{saleId}/payments")
        .requestBody?.content?.["application/json"]?.schema
    ).toEqual({ $ref: "#/components/schemas/MobileRecordPaymentSchema" });
    expect(
      openApi.components.schemas.AdminRecordPaymentSchema?.required
    ).toContain("providerTransactionId");
    expect(
      openApi.components.schemas.MobileRecordPaymentSchema?.required
    ).toContain("paymentDate");
  });

  it("documents rate-limit metadata for health, auth and general routes", () => {
    expect(
      getOperation(openApi, "POST", "/api/v1/admin/auth/login")[
        "x-rate-limit"
      ]
    ).toEqual({
      general: "apiGeneralRateLimiter",
      additional: ["adminAuthRateLimiter"],
    });
    expect(
      getOperation(openApi, "POST", "/api/v1/auth/request-otp")[
        "x-rate-limit"
      ]
    ).toEqual({
      general: "apiGeneralRateLimiter",
      additional: ["mobileOtpRateLimiter"],
    });
    expect(
      getOperation(openApi, "GET", "/api/v1/admin/users")["x-rate-limit"]
    ).toEqual({ general: "apiGeneralRateLimiter" });
  });
});

describe("AB-12 Runtime API contracts and integration readiness", () => {
  let h: TestHarness;
  let mobileUser: Awaited<ReturnType<TestHarness["loginMobileUser"]>>;
  let superAdmin: AdminActor;
  let contentManager: AdminActor;
  let supportAgent: AdminActor;
  let operationsAdmin: AdminActor;
  let financeAdmin: AdminActor;

  async function createAdminActor(
    roleCode: AdminRoleCode,
    label: string
  ): Promise<AdminActor> {
    return h.createAndAuthenticateAdmin({
      email: `ab12-${label}-${randomUUID().slice(0, 8)}-${roleCode.toLowerCase()}@pukurbondhu.test`,
      displayName: `AB-12 ${label} ${roleCode}`,
      password: PASSWORD,
      roleCode,
    });
  }

  beforeAll(async () => {
    h = await createBackendTestHarness();
    mobileUser = await h.loginMobileUser({
      phone: nextPhone(),
      displayNameBn: "AB-12 Mobile User",
      displayNameEn: "AB-12 Mobile User",
    });
    superAdmin = await createAdminActor("SUPER_ADMIN", "super");
    contentManager = await createAdminActor("CONTENT_MANAGER", "content");
    supportAgent = await createAdminActor("SUPPORT_AGENT", "support");
    operationsAdmin = await createAdminActor("OPERATIONS_ADMIN", "operations");
    financeAdmin = await createAdminActor("FINANCE_ADMIN", "finance");
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("serves health probes with correlation IDs and controlled missing-route errors", async () => {
    const legacy = await request(h.app)
      .get("/api/v1/health")
      .set("x-request-id", "ab12-health-trace")
      .expect(200);
    expect(legacy.headers["x-request-id"]).toBe("ab12-health-trace");
    expect(legacy.body).toMatchObject({
      status: "ok",
      service: "pukurbondhu-backend",
      timezone: "Asia/Dhaka",
      requestId: "ab12-health-trace",
    });
    expect(legacy.body.checks).toBeUndefined();

    const live = await request(h.app)
      .get("/api/v1/health/live")
      .set("x-request-id", "ab12-live-trace")
      .expect(200);
    expect(live.body).toMatchObject({
      status: "alive",
      service: "pukurbondhu-backend",
      requestId: "ab12-live-trace",
    });
    expect(typeof live.body.uptimeSeconds).toBe("number");
    expectRequestId(live);

    const ready = await request(h.app)
      .get("/api/v1/health/ready")
      .set("x-request-id", "ab12-ready-trace")
      .expect(200);
    expect(ready.body.status).toBe("ready");
    expect(ready.body.checks.database.status).toBe("up");
    expect(typeof ready.body.checks.database.latencyMs).toBe("number");
    expectRequestId(ready);

    const generated = await request(h.app)
      .get("/api/v1/health")
      .set("x-request-id", "invalid id with spaces")
      .expect(200);
    expect(generated.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(generated.body.requestId).not.toBe("invalid id with spaces");
    expectRequestId(generated);

    const missingRoute = await request(h.app)
      .get("/api/v1/not-a-real-route")
      .set("x-request-id", "ab12-missing-route")
      .expect(404);
    expect(missingRoute.body.code).toBe("ROUTE_NOT_FOUND");
    expectRequestId(missingRoute);
  });

  it("completes mobile OTP login and enforces mobile/admin token boundaries", async () => {
    const phone = nextPhone();
    let capturedOtp = "";
    setTestOtpSink((_phone, code) => {
      capturedOtp = code;
    });

    try {
      const otpRequest = await request(h.app)
        .post("/api/v1/auth/request-otp")
        .set("x-request-id", "ab12-otp-request")
        .send({ phone, purpose: "LOGIN" })
        .expect(200);
      expect(typeof otpRequest.body.challengeId).toBe("string");
      expect(typeof otpRequest.body.expiresAt).toBe("string");
      expectRequestId(otpRequest);

      const verified = await request(h.app)
        .post("/api/v1/auth/verify-otp")
        .set("x-request-id", "ab12-otp-verify")
        .send({
          challengeId: otpRequest.body.challengeId as string,
          phone,
          code: capturedOtp,
          deviceId: "ab12-contract-device",
          displayNameBn: "AB12 Contract User",
          displayNameEn: "AB12 Contract User",
        })
        .expect(200);
      expect(typeof verified.body.accessToken).toBe("string");
      expect(typeof verified.body.refreshToken).toBe("string");
      expect(verified.body.user.phone).toBe(phone);
      expectRequestId(verified);

      const me = await request(h.app)
        .get("/api/v1/users/me")
        .set(bearer(verified.body.accessToken as string))
        .expect(200);
      expect(me.body.user.id).toBe(verified.body.user.id);
      expectRequestId(me);
    } finally {
      setTestOtpSink(null);
    }

    const missingMobileToken = await request(h.app)
      .get("/api/v1/users/me")
      .expect(401);
    expectRequestId(missingMobileToken);

    const missingAdminToken = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .expect(401);
    expect(missingAdminToken.body.code).toBe("ADMIN_UNAUTHORIZED");
    expectRequestId(missingAdminToken);

    const mobileOnAdmin = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set(bearer(mobileUser.accessToken));
    expect([401, 403]).toContain(mobileOnAdmin.status);
    expectRequestId(mobileOnAdmin);

    const adminOnMobile = await request(h.app)
      .get("/api/v1/users/me")
      .set(bearer(superAdmin.accessToken));
    expect(adminOnMobile.status).toBe(401);
    expect(adminOnMobile.body.code).toBe("INVALID_TOKEN");
    expectRequestId(adminOnMobile);
  });

  it("enforces the admin login, MFA enrollment, verification and profile contract", async () => {
    const role = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: "OPERATIONS_ADMIN" },
    });
    const email = `ab12-mfa-flow-${randomUUID().slice(0, 8)}@pukurbondhu.test`;
    const account = await h.prisma.adminAccount.create({
      data: {
        email,
        displayName: "AB-12 MFA Flow",
        passwordHash: hashPassword(PASSWORD),
        roleId: role.id,
      },
    });

    const login = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email, password: PASSWORD })
      .expect(200);
    expect(login.body).toMatchObject({
      requiresMfa: true,
      mfaEnrolled: false,
      expiresInSeconds: 300,
    });
    expect(typeof login.body.challengeToken).toBe("string");
    expect(login.body.accessToken).toBeUndefined();
    expectRequestId(login);
    const challengeToken = login.body.challengeToken as string;

    const challengeDenied = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set(bearer(challengeToken));
    expect(challengeDenied.status).toBe(403);
    expect(challengeDenied.body.code).toBe("MFA_VERIFICATION_REQUIRED");
    expectRequestId(challengeDenied);

    const enroll = await request(h.app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set(bearer(challengeToken))
      .expect(200);
    expect(typeof enroll.body.otpauthUri).toBe("string");
    expect(typeof enroll.body.secretBase32).toBe("string");
    expect(Array.isArray(enroll.body.recoveryCodes)).toBe(true);
    expect(enroll.body.recoveryCodes.length).toBeGreaterThan(0);
    expectRequestId(enroll);

    const totp = new TOTP({
      issuer: "PukurBondhu Admin",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(enroll.body.secretBase32 as string),
    });
    const verified = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set(bearer(challengeToken))
      .send({ code: totp.generate() })
      .expect(200);
    expect(typeof verified.body.accessToken).toBe("string");
    expect(typeof verified.body.sessionId).toBe("string");
    expect(verified.body.admin).toMatchObject({
      id: account.id,
      email,
      roleCode: "OPERATIONS_ADMIN",
      requiresMfa: true,
    });
    expectRequestId(verified);

    const me = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set(bearer(verified.body.accessToken as string))
      .expect(200);
    expect(me.body.admin).toMatchObject({
      id: account.id,
      email,
      roleCode: "OPERATIONS_ADMIN",
      requiresMfa: true,
      mfaVerified: true,
    });
    expect(me.body.admin.mfaVerifiedAt).toBeTruthy();
    expect(me.body.admin.stepUpVerifiedAt).toBeTruthy();
    expect(me.body.admin.permissions).toContain("platform.support.inspect");
    expectRequestId(me);
  });

  it("returns consistent validation, malformed JSON, payload-size, not-found and conflict envelopes", async () => {
    const invalidOtp = await request(h.app)
      .post("/api/v1/auth/request-otp")
      .send({ phone: "invalid", purpose: "LOGIN" });
    expect(invalidOtp.status).toBe(422);
    expect(invalidOtp.body.code).toBe("VALIDATION_ERROR");
    expect(invalidOtp.body.fieldErrors?.phone).toBeTruthy();
    expectRequestId(invalidOtp);

    const malformed = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .set("Content-Type", "application/json")
      .set("x-request-id", "ab12-malformed-json")
      .send('{"email":"ab12@pukurbondhu.test","password":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.code).toBe("INVALID_JSON");
    expect(malformed.body.requestId).toBe("ab12-malformed-json");

    const oversized = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .set("Content-Type", "application/json")
      .send(
        JSON.stringify({
          email: "ab12@pukurbondhu.test",
          password: "x".repeat(1_100_000),
        })
      );
    expect(oversized.status).toBe(413);
    expect(oversized.body.code).toBe("PAYLOAD_TOO_LARGE");
    expectRequestId(oversized);

    const missing = await request(h.app)
      .get(`/api/v1/admin/users/${randomUUID()}`)
      .set(bearer(superAdmin.accessToken));
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe("NOT_FOUND");
    expectRequestId(missing);

    const conflict = await request(h.app)
      .post("/api/v1/admin/billing/plans")
      .set(bearer(financeAdmin.accessToken))
      .send({
        code: "PRO",
        name: "Duplicate Pro",
        description: "Duplicate plan must conflict",
        isActive: true,
        entitlements: {},
        reason: "AB-12 duplicate plan contract check",
      });
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe("PLAN_ALREADY_EXISTS");
    expectRequestId(conflict);
  });

  it("enforces pagination boundaries and returns bounded empty pages", async () => {
    const badPage = await request(h.app)
      .get("/api/v1/admin/users?page=0")
      .set(bearer(superAdmin.accessToken));
    expect(badPage.status).toBe(422);
    expect(badPage.body.code).toBe("VALIDATION_ERROR");
    expect(badPage.body.fieldErrors?.page).toBeTruthy();
    expectRequestId(badPage);

    const badSize = await request(h.app)
      .get("/api/v1/admin/users?pageSize=51")
      .set(bearer(superAdmin.accessToken));
    expect(badSize.status).toBe(422);
    expect(badSize.body.code).toBe("VALIDATION_ERROR");
    expect(badSize.body.fieldErrors?.pageSize).toBeTruthy();
    expectRequestId(badSize);

    const validPage = await request(h.app)
      .get("/api/v1/admin/users?page=1&pageSize=2")
      .set(bearer(superAdmin.accessToken))
      .expect(200);
    expect(Array.isArray(validPage.body.users)).toBe(true);
    expect(validPage.body.page).toBe(1);
    expect(validPage.body.pageSize).toBe(2);
    expect(typeof validPage.body.total).toBe("number");
    expectRequestId(validPage);

    const farPage = await request(h.app)
      .get("/api/v1/admin/users?page=9999&pageSize=2")
      .set(bearer(superAdmin.accessToken))
      .expect(200);
    expect(farPage.body.users).toEqual([]);
    expect(farPage.body.page).toBe(9999);
    expectRequestId(farPage);
  });

  it("enforces platform RBAC boundaries for content, support, finance and monitoring", async () => {
    const contentBilling = await request(h.app)
      .get("/api/v1/admin/billing/plans")
      .set(bearer(contentManager.accessToken));
    expect(contentBilling.status).toBe(403);
    expect(contentBilling.body.code).toBe("ADMIN_PERMISSION_DENIED");
    expectRequestId(contentBilling);

    const contentFinanceAnalytics = await request(h.app)
      .get("/api/v1/admin/dashboard/subscription-analytics")
      .set(bearer(contentManager.accessToken));
    expect(contentFinanceAnalytics.status).toBe(403);
    expect(contentFinanceAnalytics.body.code).toBe("ADMIN_PERMISSION_DENIED");
    expectRequestId(contentFinanceAnalytics);

    const supportMonitoring = await request(h.app)
      .get("/api/v1/admin/monitoring/overview")
      .set(bearer(supportAgent.accessToken));
    expect(supportMonitoring.status).toBe(403);
    expect(supportMonitoring.body.code).toBe("ADMIN_PERMISSION_DENIED");
    expectRequestId(supportMonitoring);

    const supportFinanceAnalytics = await request(h.app)
      .get("/api/v1/admin/dashboard/subscription-analytics")
      .set(bearer(supportAgent.accessToken));
    expect(supportFinanceAnalytics.status).toBe(403);
    expect(supportFinanceAnalytics.body.code).toBe("ADMIN_PERMISSION_DENIED");
    expectRequestId(supportFinanceAnalytics);

    const contentBackup = await request(h.app)
      .get("/api/v1/admin/backup/status")
      .set(bearer(contentManager.accessToken));
    expect(contentBackup.status).toBe(403);
    expect(contentBackup.body.code).toBe("ADMIN_PERMISSION_DENIED");
    expectRequestId(contentBackup);
  });

  it("requires reason and an approved ticket-bound grant for support farm inspection", async () => {
    const phone = nextPhone();
    const farmer = await h.loginMobileUser({
      phone,
      displayNameBn: "AB-12 Farmer",
      displayNameEn: "AB-12 Farmer",
    });
    const farmResponse = await request(h.app)
      .post("/api/v1/farms")
      .set(bearer(farmer.accessToken))
      .send({
        nameBn: "AB-12 Support Farm",
        nameEn: "AB-12 Support Farm",
        districtBn: "Dhaka",
        upazilaBn: "Savar",
      })
      .expect(201);
    const farmId = farmResponse.body.farm.id as string;

    const ticketResponse = await request(h.app)
      .post("/api/v1/admin/support/tickets")
      .set(bearer(supportAgent.accessToken))
      .send({
        userId: farmer.user.id,
        farmId,
        subject: "AB-12 support inspection ticket",
        initialMessage: "AB-12 support inspection initial message.",
      })
      .expect(201);
    const ticketId = ticketResponse.body.ticket.id as string;
    expectRequestId(ticketResponse);

    const missingReason = await request(h.app)
      .get(`/api/v1/admin/farms/${farmId}/support-inspect`)
      .set(bearer(supportAgent.accessToken));
    expect(missingReason.status).toBe(403);
    expect(missingReason.body.code).toBe("SUPPORT_REASON_REQUIRED");
    expectRequestId(missingReason);

    const missingGrant = await request(h.app)
      .get(`/api/v1/admin/farms/${farmId}/support-inspect`)
      .set(bearer(supportAgent.accessToken))
      .set("x-support-reason", "AB-12 support inspection reason");
    expect(missingGrant.status).toBe(403);
    expect(missingGrant.body.code).toBe("SUPPORT_GRANT_REQUIRED");
    expectRequestId(missingGrant);

    const grantResponse = await request(h.app)
      .post(`/api/v1/admin/farms/${farmId}/support-access-grants`)
      .set(bearer(operationsAdmin.accessToken))
      .send({
        targetAdminId: supportAgent.adminAccount.id,
        ticketId,
        durationMinutes: 60,
        reason: "AB-12 support grant request reason",
      })
      .expect(201);
    expect(grantResponse.body.grant.status).toBe("PENDING");
    expectRequestId(grantResponse);
    const grantId = grantResponse.body.grant.id as string;

    const approval = await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmId}/support-access-grants/${grantId}/approve`
      )
      .set(bearer(superAdmin.accessToken))
      .send({ reason: "AB-12 support grant approval reason" })
      .expect(200);
    expect(approval.body.grant.status).toBe("APPROVED");
    expectRequestId(approval);

    const inspection = await request(h.app)
      .get(`/api/v1/admin/farms/${farmId}/support-inspect`)
      .set(bearer(supportAgent.accessToken))
      .set("x-support-reason", "AB-12 support inspection reason")
      .expect(200);
    expect(inspection.body.redactionPolicy).toBe(
      "FINANCE_AND_OWNER_PII_REDACTED"
    );
    expect(inspection.body.farm.id).toBe(farmId);
    expect(inspection.body.farm.ownerUserId).toBeUndefined();
    expect(inspection.body.farm.currency).toBeUndefined();
    expect(inspection.body.farm.owner).toBeUndefined();
    expect(inspection.body.farm.addressBn).toBeUndefined();
    expectRequestId(inspection);
  });

  it("enforces idempotent replay and conflict behavior for mobile and billing mutations", async () => {
    const farmKey = `ab12-farm-${randomUUID()}`;
    const farmPayload = {
      nameBn: "AB-12 Idempotent Farm",
      nameEn: "AB-12 Idempotent Farm",
      districtBn: "Dhaka",
      upazilaBn: "Savar",
    };
    const firstFarm = await request(h.app)
      .post("/api/v1/farms")
      .set(bearer(mobileUser.accessToken))
      .set("Idempotency-Key", farmKey)
      .send(farmPayload)
      .expect(201);
    const farmId = firstFarm.body.farm.id as string;
    expectRequestId(firstFarm);

    const replayFarm = await request(h.app)
      .post("/api/v1/farms")
      .set(bearer(mobileUser.accessToken))
      .set("Idempotency-Key", farmKey)
      .send(farmPayload)
      .expect(201);
    expect(replayFarm.body.farm.id).toBe(farmId);
    expect(replayFarm.headers["x-request-id"]).toBeTruthy();

    const conflictingFarm = await request(h.app)
      .post("/api/v1/farms")
      .set(bearer(mobileUser.accessToken))
      .set("Idempotency-Key", farmKey)
      .send({
        ...farmPayload,
        nameBn: "AB-12 Different Farm",
        nameEn: "AB-12 Different Farm",
      });
    expect(conflictingFarm.status).toBe(409);
    expect(conflictingFarm.body.code).toBe("CONFLICT");
    expectRequestId(conflictingFarm);

    const priceKey = `ab12-price-${randomUUID()}`;
    const pricePayload = {
      currency: "USD",
      amount: "49.99",
      billingInterval: "MONTHLY",
      effectiveFrom: "2026-03-01T00:00:00.000Z",
      reason: "AB-12 idempotent plan price",
    };
    const firstPrice = await request(h.app)
      .post("/api/v1/admin/billing/plans/TEAM/prices")
      .set(bearer(financeAdmin.accessToken))
      .set("Idempotency-Key", priceKey)
      .send(pricePayload)
      .expect(201);
    expectRequestId(firstPrice);
    const priceId = firstPrice.body.price.id as string;

    const replayPrice = await request(h.app)
      .post("/api/v1/admin/billing/plans/TEAM/prices")
      .set(bearer(financeAdmin.accessToken))
      .set("Idempotency-Key", priceKey)
      .send(pricePayload)
      .expect(201);
    expect(replayPrice.body.price.id).toBe(priceId);
    expect(replayPrice.headers["x-request-id"]).toBeTruthy();

    const conflictingPrice = await request(h.app)
      .post("/api/v1/admin/billing/plans/TEAM/prices")
      .set(bearer(financeAdmin.accessToken))
      .set("Idempotency-Key", priceKey)
      .send({ ...pricePayload, amount: "59.99" });
    expect(conflictingPrice.status).toBe(409);
    expect(conflictingPrice.body.code).toBe("CONFLICT");
    expectRequestId(conflictingPrice);
  });

  it("reports honest backup, monitoring and subscription analytics contracts", async () => {
    expect(h.appliedMigrations).toContain(
      "0010_ab11_database_integrity_retention"
    );

    const backupStatus = await request(h.app)
      .get("/api/v1/admin/backup/status")
      .set(bearer(superAdmin.accessToken))
      .expect(200);
    expect(backupStatus.body.backupExecution).toMatchObject({
      implemented: false,
      verifiedStatusRequiresEvidence: true,
    });
    expect(backupStatus.body.cloudBackupProvider.requiredEnv).toBe(
      "CLOUD_BACKUP_BUCKET"
    );
    expect(backupStatus.body.latestVerifiedBackup).toBeNull();
    expectRequestId(backupStatus);

    const backupTrigger = await request(h.app)
      .post("/api/v1/admin/backup/trigger")
      .set(bearer(superAdmin.accessToken))
      .expect(200);
    expect(backupTrigger.body.verified).toBe(false);
    expect(backupTrigger.body.status).not.toBe("VERIFIED");
    expect(backupTrigger.body.backupRecord).toMatchObject({
      backupType: "RECORD_ONLY",
      verified: false,
    });
    expectRequestId(backupTrigger);

    const backupHistory = await request(h.app)
      .get("/api/v1/admin/backup/history")
      .set(bearer(superAdmin.accessToken))
      .expect(200);
    expect(Array.isArray(backupHistory.body.history)).toBe(true);
    expect(backupHistory.body.history.length).toBeGreaterThan(0);
    for (const record of backupHistory.body.history as Array<{
      status: string;
      verified: boolean;
    }>) {
      expect(record.verified).toBe(false);
      expect(record.status).not.toBe("VERIFIED");
    }
    expectRequestId(backupHistory);

    const monitoring = await request(h.app)
      .get("/api/v1/admin/monitoring/overview")
      .set(bearer(superAdmin.accessToken))
      .expect(200);
    expect(monitoring.body.backgroundJobs).toMatchObject({
      status: "NOT_CONFIGURED",
      workerImplemented: false,
      queueImplemented: false,
    });
    expect(monitoring.body.integrationHealth).toMatchObject({
      verification: "CONFIGURATION_ONLY",
      probed: false,
    });
    expectRequestId(monitoring);

    const analytics = await request(h.app)
      .get("/api/v1/admin/dashboard/subscription-analytics")
      .set(bearer(superAdmin.accessToken))
      .expect(200);
    expect(analytics.body.collectedRevenue).toBeNull();
    expect(analytics.body.recognizedRevenue).toBeNull();
    expect(analytics.body.revenueDataStatus).toBe("NO_BILLING_LEDGER");
    expectRequestId(analytics);
  });

  it("enforces admin auth rate limits with RATE_LIMITED envelopes and request IDs", async () => {
    h.app.set("trust proxy", 1);
    const ip = "203.0.113.42";
    try {
      for (let attempt = 1; attempt <= 60; attempt += 1) {
        const response = await request(h.app)
          .post("/api/v1/admin/auth/login")
          .set("X-Forwarded-For", ip)
          .send({ email: "invalid-email", password: "x" });
        expect(response.status).toBe(422);
      }

      const limited = await request(h.app)
        .post("/api/v1/admin/auth/login")
        .set("X-Forwarded-For", ip)
        .set("x-request-id", "ab12-rate-limit")
        .send({ email: "invalid-email", password: "x" });
      expect(limited.status).toBe(429);
      expect(limited.body.code).toBe("RATE_LIMITED");
      expect(typeof limited.body.message).toBe("string");
      expect(limited.body.requestId).toBe("ab12-rate-limit");
      expect(limited.headers["x-request-id"]).toBe("ab12-rate-limit");
    } finally {
      h.app.set("trust proxy", false);
    }
  });
});
