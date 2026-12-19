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
      if (content.includes("getPrisma") || content.includes("prisma-client")) {
        violations.push(`${rel(file)} accesses Prisma directly`);
      }
      if (content.includes('from "zod"')) {
        violations.push(`${rel(file)} defines Zod schemas`);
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
});
