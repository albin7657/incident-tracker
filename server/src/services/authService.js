import bcrypt from "bcryptjs";
import { User } from "../models/User.js";
import { signToken } from "../utils/token.js";
import { httpError } from "../utils/httpError.js";

const BCRYPT_COST = 12;
const DUPLICATE_KEY = 11000;

// Compared against when no user has the email, so a missing account takes as
// long to reject as a wrong password and timing doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", BCRYPT_COST);

const invalidCredentials = () => httpError(401, "Invalid email or password");
const emailTaken = () => httpError(409, "Email already registered");

export async function register({ name, email, password }) {
  if (await User.exists({ email })) throw emailTaken();

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  let user;
  try {
    user = await User.create({ name, email, passwordHash });
  } catch (err) {
    // Two registrations for the same email at once: the unique index rejects the second
    if (err?.code === DUPLICATE_KEY) throw emailTaken();
    throw err;
  }

  return { token: signToken(user.id), user };
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select("+passwordHash");
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !matches) throw invalidCredentials();

  return { token: signToken(user.id), user };
}
