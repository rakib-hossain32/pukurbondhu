import { redactSensitiveObject } from "../middleware/redact-sensitive.js";
import { env } from "../../config/env.js";
function writeLog(level, message, meta) {
    if (env.isTest && level === "info") {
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
    }
    else if (level === "warn") {
        console.warn(serialized);
    }
    else {
        console.log(serialized);
    }
}
export const logger = {
    info: (message, meta) => writeLog("info", message, meta),
    warn: (message, meta) => writeLog("warn", message, meta),
    error: (message, meta) => writeLog("error", message, meta),
};
//# sourceMappingURL=logger.js.map