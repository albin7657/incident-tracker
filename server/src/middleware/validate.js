import { httpError } from "../utils/httpError.js";

// Validates req.body (default) or req.query against a zod schema; unknown keys are dropped.
// Body: req.body is replaced with the parsed data.
// Query: the parsed data goes in req.validatedQuery, because req.query is a
// read-only getter in Express 5 and must not be assigned to.
export function validate(schema, source = "body") {
  return (req, res, next) => {
    const input = source === "query" ? req.query : req.body;
    const result = schema.safeParse(input ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      return next(httpError(400, "Validation failed", details));
    }
    if (source === "query") req.validatedQuery = result.data;
    else req.body = result.data;
    next();
  };
}
