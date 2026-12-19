export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly fieldErrors?: Record<string, string>;
  public readonly details?: unknown;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    options?: {
      fieldErrors?: Record<string, string>;
      details?: unknown;
    }
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = options?.fieldErrors;
    this.details = options?.details;
  }
}

export class DomainConflictError extends AppError {
  constructor(code: string, message: string, details?: unknown) {
    super(409, code, message, { details });
  }
}

export class ValidationError extends AppError {
  constructor(
    message = "তথ্য যাচাইয়ে ত্রুটি রয়েছে।",
    fieldErrors?: Record<string, string>
  ) {
    super(422, "VALIDATION_ERROR", message, { fieldErrors });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "অনুমোদিত সেশন প্রয়োজন।", code = "UNAUTHORIZED") {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "এই কাজের অনুমতি আপনার নেই।",
    code = "FORBIDDEN"
  ) {
    super(403, code, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "নির্ধারিত তথ্য পাওয়া যায়নি।") {
    super(404, "NOT_FOUND", message);
  }
}

export class ConflictError extends AppError {
  constructor(message = "তথ্যে সংস্করণ বিরোধ বা ডুপ্লিকেট পাওয়া গেছে।", details?: unknown) {
    super(409, "CONFLICT", message, { details });
  }
}

export class AuditPersistenceError extends AppError {
  constructor(
    message = "The audit event could not be recorded; the operation was not completed."
  ) {
    super(500, "AUDIT_WRITE_FAILED", message);
  }
}

export class CurrencyMismatchError extends AppError {
  constructor(message = "Currency does not match the billing record.") {
    super(422, "CURRENCY_MISMATCH", message);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(
    message = "Too many requests. Please retry later.",
    code = "TOO_MANY_REQUESTS"
  ) {
    super(429, code, message);
  }
}

export class InsufficientStockError extends AppError {
  constructor(message = "মজুদের চেয়ে বেশি খাদ্য ব্যবহার করা যাবে না।") {
    super(422, "INSUFFICIENT_STOCK", message);
  }
}
