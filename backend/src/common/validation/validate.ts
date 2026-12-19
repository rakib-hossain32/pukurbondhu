import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { ValidationError } from "../errors/app-error.js";

export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join(".") || "body";
        fieldErrors[key] = issue.message;
      }
      next(new ValidationError("অনুরোধের তথ্য যাচাই ব্যর্থ হয়েছে।", fieldErrors));
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateOptionalBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join(".") || "body";
        fieldErrors[key] = issue.message;
      }
      next(new ValidationError("অনুরোধের তথ্য যাচাই ব্যর্থ হয়েছে।", fieldErrors));
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join(".") || "query";
        fieldErrors[key] = issue.message;
      }
      next(new ValidationError("কোয়েরি প্যারামিটার সঠিক নয়।", fieldErrors));
      return;
    }
    req.validatedQuery = result.data as Record<string, unknown>;
    next();
  };
}

export function validateParams<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join(".") || "params";
        fieldErrors[key] = issue.message;
      }
      next(new ValidationError("রাউট প্যারামিটার সঠিক নয়।", fieldErrors));
      return;
    }
    req.validatedParams = result.data as Record<string, unknown>;
    next();
  };
}
