import jwt from "jsonwebtoken";

const ALGORITHM = "HS256";

// The secret is read on each call so it works however dotenv is loaded.
function secret() {
  const value = process.env.JWT_SECRET;
  if (!value) throw new Error("JWT_SECRET is missing in .env");
  return value;
}

export function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, secret(), {
    algorithm: ALGORITHM,
    expiresIn: "1d",
  });
}

export function verifyToken(token) {
  return jwt.verify(token, secret(), { algorithms: [ALGORITHM] });
}
