import { ValidationError } from "../errors/app-error.js";
export function validateBody(schema) {
    return (req, _res, next) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            const fieldErrors = {};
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
export function validateQuery(schema) {
    return (req, _res, next) => {
        const result = schema.safeParse(req.query);
        if (!result.success) {
            const fieldErrors = {};
            for (const issue of result.error.issues) {
                const key = issue.path.join(".") || "query";
                fieldErrors[key] = issue.message;
            }
            next(new ValidationError("কোয়েরি প্যারামিটার সঠিক নয়।", fieldErrors));
            return;
        }
        req.validatedQuery = result.data;
        next();
    };
}
export function validateParams(schema) {
    return (req, _res, next) => {
        const result = schema.safeParse(req.params);
        if (!result.success) {
            const fieldErrors = {};
            for (const issue of result.error.issues) {
                const key = issue.path.join(".") || "params";
                fieldErrors[key] = issue.message;
            }
            next(new ValidationError("রাউট প্যারামিটার সঠিক নয়।", fieldErrors));
            return;
        }
        req.validatedParams = result.data;
        next();
    };
}
//# sourceMappingURL=validate.js.map