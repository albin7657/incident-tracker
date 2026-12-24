import mongoose from "mongoose";
import { httpError } from "../utils/httpError.js";

// 400 before the handler runs, so an invalid id never reaches a query as a CastError (500)
export function validateObjectId(param, message) {
  return (req, res, next) => {
    if (!mongoose.isObjectIdOrHexString(req.params[param])) return next(httpError(400, message));
    next();
  };
}
