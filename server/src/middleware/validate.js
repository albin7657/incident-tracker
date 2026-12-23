import { httpError } from "../utils/httpError.js";

// Replaces req.body with the parsed data; unknown keys are dropped.
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      return next(httpError(400, "Validation failed", details));
    }
    req.body = result.data;
    next();
  };
}
