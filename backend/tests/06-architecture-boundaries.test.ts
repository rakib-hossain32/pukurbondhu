import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const backendRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const modulesRoot = path.join(backendRoot, "src", "modules");

function walk(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

function rel(file: string): string {
  return path.relative(backendRoot, file).split(path.sep).join("/");
}

function moduleDirs(): string[] {
  const dirs: string[] = [];
  for (const entry of fs.readdirSync(modulesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (entry.name === "admin") {
      const adminRoot = path.join(modulesRoot, "admin");
      for (const adminEntry of fs.readdirSync(adminRoot, { withFileTypes: true })) {
        if (adminEntry.isDirectory()) {
          dirs.push(path.join(adminRoot, adminEntry.name));
        }
      }
    } else {
      dirs.push(path.join(modulesRoot, entry.name));
    }
  }
  return dirs;
}

describe("Layered Modular Monolith Architecture Boundaries", () => {
  const allFiles = walk(modulesRoot);
  const routeFiles = allFiles.filter((file) => file.endsWith(".routes.ts"));

  it("keeps route files free of Prisma queries, Zod schemas, audit writes and business logic", () => {
    expect(routeFiles.length).toBeGreaterThanOrEqual(34);
    const forbidden = [
      "getPrisma(",
      "prisma-client",
      'from "zod"',
      "audit-writer",
      ".findMany(",
      ".findUnique(",
      ".create(",
      ".update(",
      "$transaction",
    ];

    const violations: string[] = [];
    for (const file of routeFiles) {
      const content = fs.readFileSync(file, "utf8");
      for (const token of forbidden) {
        if (content.includes(token)) {
          violations.push(`${rel(file)} contains ${token}`);
        }
      }
      if (!content.includes(".controller.js")) {
        violations.push(`${rel(file)} does not delegate to a controller`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("keeps controllers free of direct Prisma access and Zod schema definitions", () => {
    const controllers = allFiles.filter((file) =>
      file.endsWith(".controller.ts")
    );
    expect(controllers.length).toBeGreaterThanOrEqual(34);

    const violations: string[] = [];
    for (const file of controllers) {
      const content = fs.readFileSync(file, "utf8");
      const forbidden = [
        "getPrisma",
        "prisma-client",
        'from "zod"',
        "audit-writer",
        "$transaction",
        ".findMany(",
        ".findUnique(",
        ".create(",
        ".update(",
      ];
      for (const token of forbidden) {
        if (content.includes(token)) {
          violations.push(`${rel(file)} contains ${token}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("keeps services free of Express/HTTP and direct Prisma client access", () => {
    const services = allFiles.filter(
      (file) => file.endsWith(".service.ts") && !file.endsWith(".test.ts")
    );
    expect(services.length).toBeGreaterThanOrEqual(34);

    const violations: string[] = [];
    for (const file of services) {
      const content = fs.readFileSync(file, "utf8");
      if (content.includes('from "express"')) {
        violations.push(`${rel(file)} imports express`);
      }
      if (content.includes("getPrisma")) {
        violations.push(`${rel(file)} calls getPrisma directly`);
      }
      if (content.includes("prisma-client")) {
        violations.push(`${rel(file)} imports the Prisma client directly`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("keeps repositories free of Express/HTTP concerns", () => {
    const repositories = allFiles.filter((file) =>
      file.endsWith(".repository.ts")
    );
    expect(repositories.length).toBeGreaterThanOrEqual(34);

    const violations: string[] = [];
    for (const file of repositories) {
      const content = fs.readFileSync(file, "utf8");
      if (content.includes('from "express"')) {
        violations.push(`${rel(file)} imports express`);
      }
      if (content.includes("res.status(") || content.includes("res.json(")) {
        violations.push(`${rel(file)} contains HTTP response logic`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("ensures every module exposes routes, controllers, services and repositories", () => {
    const missing: string[] = [];
    for (const dir of moduleDirs()) {
      const name = path.basename(dir);
      const routes = fs
        .readdirSync(dir)
        .some((file) => file.endsWith(".routes.ts"));
      if (!routes) {
        missing.push(`${name} is missing a .routes.ts file`);
      }
      for (const layer of ["controllers", "services", "repositories"]) {
        const layerPath = path.join(dir, layer);
        if (
          !fs.existsSync(layerPath) ||
          fs.statSync(layerPath).isDirectory() === false ||
          fs.readdirSync(layerPath).length === 0
        ) {
          missing.push(`${name} is missing ${layer}/ implementation`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("keeps shared infrastructure free of direct Prisma client access", () => {
    const commonRoot = path.join(backendRoot, "src", "common");
    const sharedFiles = walk(commonRoot).filter((file) => file.endsWith(".ts"));
    const violations: string[] = [];

    for (const file of sharedFiles) {
      const content = fs.readFileSync(file, "utf8");
      if (content.includes("getPrisma(") || content.includes("prisma-client")) {
        violations.push(rel(file));
      }
    }

    expect(violations).toEqual([]);
  });

  it("keeps mobile and platform-admin authorization guards in their owning modules", () => {
    const srcRoot = path.join(backendRoot, "src");
    const sourceFiles = walk(srcRoot).filter((file) => file.endsWith(".ts"));
    const violations = sourceFiles
      .filter((file) => fs.readFileSync(file, "utf8").includes("common/guards"))
      .map(rel);

    expect(violations).toEqual([]);
    expect(
      fs.existsSync(path.join(srcRoot, "modules", "auth", "guards", "mobile-auth.guard.ts"))
    ).toBe(true);
    expect(
      fs.existsSync(
        path.join(srcRoot, "modules", "admin", "auth", "guards", "admin-auth.guard.ts")
      )
    ).toBe(true);
    expect(
      fs.existsSync(path.join(srcRoot, "modules", "farms", "guards", "farm-scope.guard.ts"))
    ).toBe(true);
  });

  it("keeps module dependencies acyclic and platform-admin isolated from mobile farm modules", () => {
    const moduleKey = (file: string): string => {
      const parts = path.relative(modulesRoot, file).split(path.sep);
      return parts[0] === "admin" ? `admin/${parts[1]}` : (parts[0] ?? "");
    };
    const isInsideModules = (file: string): boolean =>
      file === modulesRoot || file.startsWith(`${modulesRoot}${path.sep}`);
    const edges = new Map<string, Set<string>>();

    for (const file of allFiles.filter((item) => item.endsWith(".ts"))) {
      const sourceModule = moduleKey(file);
      const content = fs.readFileSync(file, "utf8");
      for (const match of content.matchAll(/from\s+["']([^"']+)["']/g)) {
        const specifier = match[1];
        if (!specifier?.startsWith(".")) continue;
        const target = path.resolve(
          path.dirname(file),
          specifier.replace(/\.js$/, ".ts")
        );
        if (!fs.existsSync(target) || !isInsideModules(target)) continue;
        const targetModule = moduleKey(target);
        if (sourceModule === targetModule) continue;
        if (!edges.has(sourceModule)) edges.set(sourceModule, new Set());
        edges.get(sourceModule)!.add(targetModule);
      }
    }

    const crossDomainViolations: string[] = [];
    for (const [from, targets] of edges) {
      const fromAdmin = from.startsWith("admin/");
      for (const to of targets) {
        if (fromAdmin !== to.startsWith("admin/")) {
          crossDomainViolations.push(`${from} -> ${to}`);
        }
      }
    }
    expect(crossDomainViolations).toEqual([]);

    const cycles: string[] = [];
    const visited = new Set<string>();
    const stack: string[] = [];
    const visit = (node: string): void => {
      visited.add(node);
      stack.push(node);
      for (const next of edges.get(node) ?? []) {
        const cycleStart = stack.indexOf(next);
        if (cycleStart !== -1) {
          cycles.push([...stack.slice(cycleStart), next].join(" -> "));
        } else if (!visited.has(next)) {
          visit(next);
        }
      }
      stack.pop();
    };
    for (const node of edges.keys()) {
      if (!visited.has(node)) visit(node);
    }

    expect(cycles).toEqual([]);
  });
});
