import { ZodError } from "zod";
import { Prisma } from "../../../generated/prisma/client.js";
import { AppError } from "../errors/app-error.js";
import { logger } from "../logging/logger.js";
function getBodyParserErrorCode(err) {
    if (!(err instanceof Error)) {
        return null;
    }
    const parserError = err;
    if (parserError.type === "entity.parse.failed" ||
        (err instanceof SyntaxError && parserError.status === 400)) {
        return "INVALID_JSON";
    }
    if (parserError.type === "entity.too.large" ||
        parserError.status === 413 ||
        parserError.statusCode === 413) {
        return "PAYLOAD_TOO_LARGE";
    }
    return null;
}
export function errorHandlerMiddleware(err, req, res, next) {
    if (res.headersSent) {
        next(err);
        return;
    }
    const requestId = req.requestId ?? "req-unknown";
    if (err instanceof AppError) {
        res.status(err.statusCode).json({
            code: err.code,
            message: err.message,
            ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
            ...(err.details !== undefined ? { details: err.details } : {}),
            requestId,
        });
        return;
    }
    const bodyParserError = getBodyParserErrorCode(err);
    if (bodyParserError === "INVALID_JSON") {
        res.status(400).json({
            code: "INVALID_JSON",
            message: "Malformed JSON request body.",
            requestId,
        });
        return;
    }
    if (bodyParserError === "PAYLOAD_TOO_LARGE") {
        res.status(413).json({
            code: "PAYLOAD_TOO_LARGE",
            message: "Request body exceeds the allowed size limit.",
            requestId,
        });
        return;
    }
    if (err instanceof ZodError) {
        const fieldErrors = {};
        for (const issue of err.issues) {
            const key = issue.path.join(".") || "body";
            fieldErrors[key] = issue.message;
        }
        res.status(422).json({
            code: "VALIDATION_ERROR",
            message: "প্রদত্ত তথ্য সঠিক নয়। অনুগ্রহ করে সব ঘর যাচাই করুন।",
            fieldErrors,
            requestId,
        });
        return;
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === "P2002") {
            res.status(409).json({
                code: "UNIQUE_CONFLICT",
                message: "এই তথ্যটি ইতিমধ্যে সংরক্ষিত রয়েছে।",
                requestId,
            });
            return;
        }
        if (err.code === "P2003" || err.code === "P2025") {
            res.status(404).json({
                code: "REFERENCE_NOT_FOUND",
                message: "সংশ্লিষ্ট রেকর্ড পাওয়া যায়নি।",
                requestId,
            });
            return;
        }
        if (err.code === "P2023") {
            res.status(422).json({
                code: "INVALID_IDENTIFIER",
                message: "প্রদত্ত আইডি বা রেফারেন্স ফরম্যাট সঠিক নয়।",
                requestId,
            });
            return;
        }
    }
    const errMsg = err instanceof Error ? err.message : "Unknown error";
    if (errMsg.includes("append-only and cannot be modified or deleted")) {
        res.status(403).json({
            code: "AUDIT_IMMUTABLE",
            message: "Audit records are append-only and immutable.",
            requestId,
        });
        return;
    }
    logger.error("unhandled_server_error", {
        requestId,
        method: req.method,
        path: req.originalUrl.split("?")[0] ?? req.path,
        errorName: err instanceof Error ? err.name : typeof err,
        error: errMsg,
    });
    res.status(500).json({
        code: "INTERNAL_ERROR",
        message: "সার্ভারে একটি অপ্রত্যাশিত ত্রুটি ঘটেছে।",
        requestId,
    });
}
//# sourceMappingURL=error-handler.js.map