import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { verifyToken } from "../utils/token.js";
import { httpError } from "../utils/httpError.js";

const notAuthenticated = () => httpError(401, "Not authenticated");

// 401 only for token problems or a missing user. Anything else, such as a
// database failure, goes to errorHandler as a 500.
export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization ?? "").split(" ");
  if (scheme !== "Bearer" || !token) return next(notAuthenticated());

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    // TokenExpiredError and NotBeforeError extend JsonWebTokenError
    if (err instanceof jwt.JsonWebTokenError) return next(notAuthenticated());
    throw err;
  }

  // A non-ObjectId id would make findById throw a CastError (a 500).
  // isValidObjectId also accepts any 12-character string, so use the strict check.
  if (!mongoose.isObjectIdOrHexString(payload.sub)) return next(notAuthenticated());

  const user = await User.findById(payload.sub);
  if (!user) return next(notAuthenticated());

  req.user = user;
  next();
}
