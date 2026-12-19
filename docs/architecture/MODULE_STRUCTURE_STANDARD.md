# PukurBondhu Backend — Module Structure Standard

**Applies to:** every directory under `backend/src/modules/` (22 core modules + 12 admin modules).

## 1. Canonical Folder Layout

```text
src/modules/<module-name>/
  <module-name>.routes.ts        # thin Express router factory
  controllers/
    <module-name>.controller.ts  # HTTP adapter (class with arrow handlers + singleton)
  services/
    <module-name>.service.ts     # business rules, transactions, audit, orchestration
  repositories/
    <module-name>.repository.ts  # Prisma access only (class + singleton)
  validations/
    <module-name>.validation.ts  # Zod schemas + inferred input types (only when input exists)
  dto/
    <module-name>.dto.ts         # response/request contract interfaces
  mappers/
    <module-name>.mapper.ts      # entity -> DTO mapping (only when serialization exists)
  __tests__/
    <module-name>.service.test.ts # optional focused unit tests
```

Current inventory: **34** route files, **34** controllers, **34** services, **35** repository files (34 module repositories + `farms/repositories/farm-scope.repository.ts`), **34** DTO files, **29** validation files, **31** mapper files, **5** module-owned guards, and **8** module unit-test files. Layers that would be empty (e.g. read-only modules without payloads) are intentionally omitted rather than created blank.

## 2. Layer Rules

### Routes (`*.routes.ts`)
- Export `create<Module>Router(): Router`.
- Attach auth, permission/scope guards, validation middleware and controller handler — nothing else.
- May use `router.use(...)` only when every route in the module shares the same guard/permission (admin `configuration`, `content`, `support`, `dashboard`, `monitoring`).
- **Forbidden:** `getPrisma`, `prisma-client`, `from "zod"`, `audit-writer`, query calls (`.findMany(`, `.create(`, ...), `$transaction`, inline handlers.
- Verified automatically by `tests/06-architecture-boundaries.test.ts`.

### Guards (`guards/*.guard.ts`)
- Guards live in the module that owns the authorization decision: `auth/guards/mobile-auth.guard.ts`, `admin/auth/guards/{admin-auth,admin-permission}.guard.ts`, `admin/support/guards/admin-support-access.guard.ts`, `farms/guards/farm-scope.guard.ts`.
- A guard may call its own module's repository (e.g. `authRepository.findSessionForAuth`, `adminAuthRepository.findSessionWithAdminAndMfa`, `adminSupportRepository.findActiveAccessGrant`, `farmScopeRepository`) and the shared `writeAdminAuditLog` in `common/audit/admin-audit-writer.ts`.
- **Forbidden:** placing domain guards in `common/guards/`; admin guards importing mobile modules or vice versa. Enforced by `tests/06-architecture-boundaries.test.ts`.

### Controllers (`*.controller.ts`)
- Class with arrow-function handlers `(req, res, next) => Promise<void>`; export singleton instance.
- Read `req.validatedQuery`, `req.body`, `req.adminUser`, `getUuidParam(req, "...")`.
- Throw `UnauthorizedError` when `req.adminUser` is missing; otherwise forward errors with `next(err)`.
- Append `requestId: req.requestId` to every JSON response; choose the HTTP status explicitly.
- **Forbidden:** Prisma access, Zod schemas, business logic.

### Services (`*.service.ts`)
- Class with constructor injection and production default singleton:
  ```ts
  constructor(private readonly repo: MyRepository = myRepository) {}
  ```
- Enforce business invariants, run transactions through repository `withTransaction` helpers, call `writeAdminAuditLog` from `common/audit/admin-audit-writer.ts` for sensitive admin actions, coordinate with other modules through their exported services/mappers.
- Return DTOs mapped via the module's mapper.
- **Forbidden:** Express imports, `getPrisma`, request/response objects.

### Repositories (`*.repository.ts`)
- Only place that imports `getPrisma`.
- Expose intent-revealing methods (`searchTickets`, `findTicketForDetail`, `updatePondAtomicVersionTx`, ...). Transactions exposed as `withTransaction<T>(fn)`.
- **Forbidden:** Express/HTTP imports, `res.*`, user-facing validation messages.

### Validations (`*.validation.ts`)
- All Zod schemas, inferred types, and lenient query normalizers (e.g. `resolveDateWindow`, `MonitoringOverviewQuerySchema`).
- Preserve legacy leniency where the contract depended on it (dashboard date fallbacks, monitoring `hours` clamps).

### DTOs & Mappers
- DTOs mirror the public JSON contract. Mappers build explicit objects (never `...entity` for sensitive tables), mask phone numbers, drop password hashes/tokens/secrets, and convert `BigInt`→`number`/`null` where the legacy contract exposed numbers.

## 3. Conventions

- ESM imports always end in `.js` (NodeNext resolution).
- Parameter validation for UUID path params uses `getUuidParam(req, "<name>")` in the controller.
- Body/query validation uses `validateBody(Schema)` / `validateQuery(Schema)`; failures become HTTP 422 `VALIDATION_ERROR` with `fieldErrors`.
- Pagination responses spread `{ ...result, requestId }` where `result` contains `{ items, total, page, pageSize }` (field name varies by module: `users`, `farms`, `logs`, `tickets`).
- Admin permission strings are centralised in `database/seed-rbac.ts` (`ADMIN_PERMISSIONS`, `ROLE_PERMISSION_MAP`).

## 4. Dependency Direction

```text
routes -> guards + validations + controllers
guards -> own module repository + common/audit writer
controllers -> services
services -> repositories + mappers + dto + other modules' services/mappers + common/audit writer
repositories -> prisma-client
common/* -> database/repositories adapters (never prisma-client directly)
```

No cycle may be introduced between modules. Cross-module calls are one-directional service/mapper/guard dependencies, and admin modules must not import mobile/farm modules (or vice versa); both are enforced by `tests/06-architecture-boundaries.test.ts` (see `MODULE_DEPENDENCY_MAP.md`).

## 5. Adding a New Module Checklist

1. Create `<module>/` with route/controller/service/repository (+ validation/dto/mapper if needed).
2. Register the router in `src/bootstrap/routes.ts` under `/api/v1` (core) or `/api/v1/admin` (admin); keep `src/app.ts` as a thin composition root.
3. Add permission code to `ADMIN_PERMISSIONS` / `ROLE_PERMISSION_MAP` if admin.
4. Add audit actions to `ADMIN_AUDIT_SPECIFICATION.md` when writing audit logs.
5. Add at least one integration/contract test; run `typecheck`, `lint`, `test` (architecture boundary tests will verify layering and acyclicity).
