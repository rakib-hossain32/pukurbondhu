import type { Request } from "express";
import { ValidationError } from "../errors/app-error.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getParam(req: Request, name: string): string {
  const val = req.params[name];
  if (typeof val === "string" && val.trim().length > 0) {
    return val.trim();
  }
  if (Array.isArray(val) && typeof val[0] === "string" && val[0].trim().length > 0) {
    return val[0].trim();
  }
  throw new ValidationError("প্রয়োজনীয় রাউট প্যারামিটার অনুপস্থিত।", {
    [name]: "Missing route parameter",
  });
}

export function getOptionalParam(req: Request, name: string): string | undefined {
  const val = req.params[name];
  if (typeof val === "string" && val.trim().length > 0) {
    return val.trim();
  }
  if (Array.isArray(val) && typeof val[0] === "string" && val[0].trim().length > 0) {
    return val[0].trim();
  }
  return undefined;
}

export function getUuidParam(req: Request, name: string): string {
  const value = getParam(req, name);
  if (!UUID_REGEX.test(value)) {
    throw new ValidationError("অবৈধ আইডি ফরম্যাট।", {
      [name]: "Must be a valid UUID",
    });
  }
  return value;
}

export function getOptionalUuidParam(req: Request, name: string): string | undefined {
  const value = getOptionalParam(req, name);
  if (!value) {
    return undefined;
  }
  if (!UUID_REGEX.test(value)) {
    throw new ValidationError("অবৈধ আইডি ফরম্যাট।", {
      [name]: "Must be a valid UUID",
    });
  }
  return value;
}
