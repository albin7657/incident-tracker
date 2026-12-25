import { ApiError } from "../api/client.js";

// Splits a failed request into per-field errors (from error.details) and a banner message.
// The banner is used when the server gave no field details (401, 409, unreachable, 500).
export function toFormErrors(err) {
  if (err instanceof ApiError) {
    const fields = err.fieldErrors();
    const hasFields = Object.keys(fields).length > 0;
    return { fields, banner: hasFields ? "" : err.message };
  }
  return { fields: {}, banner: "Something went wrong" };
}

// A message safe to show: the server's (via ApiError), never a raw JavaScript error
// such as "Cannot read properties of null".
export function errorMessage(err, fallback) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}
