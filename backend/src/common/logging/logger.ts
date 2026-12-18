import { redactSensitiveObject } from "../middleware/redact-sensitive.js";

type LogLevel = "info" | "warn" | "error";

function writeLog(level: LogLevel, message: string, meta?: Record<string, unknown>) {
  if (process.env.NODE_ENV === "test" && level === "info") {
    return;
  }
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...(meta ? { meta: redactSensitiveObject(meta) } : {}),
  };
  const serialized = JSON.stringify(entry);
  if (level === "error") {
    console.error(serialized);
  } else if (level === "warn") {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
}

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) =>
    writeLog("info", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) =>
    writeLog("warn", message, meta),
  error: (message: string, meta?: Record<string, unknown>) =>
    writeLog("error", message, meta),
};
