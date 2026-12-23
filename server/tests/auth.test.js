import { describe, it, expect, vi, afterEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import app from "../src/app.js";
import { User } from "../src/models/User.js";

const SECRET = "test-secret"; // set by tests/setup.js
const PASSWORD = "correct-horse-battery";

// bcrypt cost 12 makes every registration/login slow; give tests room.
const SLOW = { timeout: 20_000 };

afterEach(() => {
  vi.restoreAllMocks();
});

function registerUser(overrides = {}) {
  return request(app)
    .post("/api/auth/register")
    .send({ name: "Ann", email: "ann@example.com", password: PASSWORD, ...overrides });
}

function login(body) {
  return request(app).post("/api/auth/login").send(body);
}

function me(authorization) {
  const req = request(app).get("/api/auth/me");
  return authorization === undefined ? req : req.set("Authorization", authorization);
}

async function storedUser(email) {
  return User.findOne({ email }).select("+passwordHash");
}

// Neither the field name nor the hash value may leak anywhere in the response
function expectNoPasswordHash(body, hash) {
  const json = JSON.stringify(body);
  expect(json).not.toContain("passwordHash");
  if (hash) expect(json).not.toContain(hash);
}

function expectPublicUser(user, { name, email }) {
  expect(user).toMatchObject({
    id: expect.any(String),
    name,
    email,
    createdAt: expect.any(String),
    updatedAt: expect.any(String),
  });
  expect(user).not.toHaveProperty("_id");
  expect(user).not.toHaveProperty("__v");
  expect(mongoose.isValidObjectId(user.id)).toBe(true);
}

const NOT_AUTHENTICATED = { error: { message: "Not authenticated" } };
const INVALID_CREDENTIALS = { error: { message: "Invalid email or password" } };

describe("POST /api/auth/register", SLOW, () => {
  it("returns 201 with a token and the public user, never the password hash", async () => {
    const res = await registerUser();

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe("string");
    expectPublicUser(res.body.user, { name: "Ann", email: "ann@example.com" });

    const stored = await storedUser("ann@example.com");
    expect(stored.passwordHash).toEqual(expect.any(String));
    expectNoPasswordHash(res.body, stored.passwordHash);
  });

  it("stores the email trimmed and lowercased", async () => {
    const res = await registerUser({ email: "  Ann@Example.COM " });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("ann@example.com");

    const docs = await User.find({}).lean();
    expect(docs).toHaveLength(1);
    expect(docs[0].email).toBe("ann@example.com");
  });

  it("rejects a duplicate email with 409", async () => {
    expect((await registerUser()).status).toBe(201);

    const res = await registerUser({ name: "Other" });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { message: "Email already registered" } });
    expect(await User.countDocuments()).toBe(1);
  });

  it("rejects a duplicate email that differs only in case and whitespace", async () => {
    expect((await registerUser()).status).toBe(201);

    const res = await registerUser({ email: " ANN@example.Com" });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { message: "Email already registered" } });
    expect(await User.countDocuments()).toBe(1);
  });

  it.each([
    {
      case: "missing name",
      body: { email: "ann@example.com", password: PASSWORD },
      path: "name",
      message: "Name is required",
    },
    {
      case: "blank name",
      body: { name: "   ", email: "ann@example.com", password: PASSWORD },
      path: "name",
      message: "Name is required",
    },
    {
      case: "invalid email",
      body: { name: "Ann", email: "not-an-email", password: PASSWORD },
      path: "email",
      message: "Email is invalid",
    },
    {
      case: "email longer than 254 characters",
      body: { name: "Ann", email: `${"a".repeat(245)}@example.com`, password: PASSWORD },
      path: "email",
      message: "Email must be at most 254 characters",
    },
    {
      case: "missing email",
      body: { name: "Ann", password: PASSWORD },
      path: "email",
      message: "Email is required",
    },
    {
      case: "short password",
      body: { name: "Ann", email: "ann@example.com", password: "short" },
      path: "password",
      message: "Password must be at least 8 characters",
    },
    {
      case: "missing password",
      body: { name: "Ann", email: "ann@example.com" },
      path: "password",
      message: "Password is required",
    },
  ])("returns 400 for $case", async ({ body, path, message }) => {
    const res = await request(app).post("/api/auth/register").send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Validation failed");
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details).toContainEqual({ path, message });
    expect(await User.countDocuments()).toBe(0);
  });

  it("returns 400 with a details entry per invalid field for an empty body", async () => {
    const res = await request(app).post("/api/auth/register").send({});

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Validation failed");
    const paths = res.body.error.details.map((d) => d.path).sort();
    expect(paths).toEqual(["email", "name", "password"]);
  });

  it("ignores a client-supplied passwordHash", async () => {
    const forged = await bcrypt.hash("attacker-password", 4);

    const res = await registerUser({ passwordHash: forged });
    expect(res.status).toBe(201);

    const stored = await storedUser("ann@example.com");
    expect(stored.passwordHash).not.toBe(forged);
    expectNoPasswordHash(res.body, forged);

    const ok = await login({ email: "ann@example.com", password: PASSWORD });
    expect(ok.status).toBe(200);

    const forgedLogin = await login({ email: "ann@example.com", password: "attacker-password" });
    expect(forgedLogin.status).toBe(401);
  });

  describe("password byte limit (bcrypt uses only 72 bytes)", () => {
    it("accepts 36 × 'é' (72 bytes)", async () => {
      const password = "é".repeat(36);
      expect(Buffer.byteLength(password, "utf8")).toBe(72);

      const res = await registerUser({ password });
      expect(res.status).toBe(201);
    });

    it("rejects 37 × 'é' (37 characters, 74 bytes)", async () => {
      const password = "é".repeat(37);
      expect(password).toHaveLength(37);
      expect(Buffer.byteLength(password, "utf8")).toBe(74);

      const res = await registerUser({ password });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe("Validation failed");
      expect(res.body.error.details).toContainEqual({
        path: "password",
        message: "Password must be at most 72 bytes",
      });
      expect(await User.countDocuments()).toBe(0);
    });

    it("accepts 18 × '😀' (72 bytes) and can log in with it", async () => {
      const password = "😀".repeat(18);
      expect(Buffer.byteLength(password, "utf8")).toBe(72);

      const res = await registerUser({ password });
      expect(res.status).toBe(201);

      const ok = await login({ email: "ann@example.com", password });
      expect(ok.status).toBe(200);
    });
  });

  it("lets only one of two concurrent registrations for the same email succeed", async () => {
    const [a, b] = await Promise.all([
      registerUser({ name: "First" }),
      registerUser({ name: "Second" }),
    ]);

    const statuses = [a.status, b.status].sort((x, y) => x - y);
    expect(statuses).toEqual([201, 409]);

    const loser = a.status === 409 ? a : b;
    expect(loser.body).toEqual({ error: { message: "Email already registered" } });

    expect(await User.countDocuments({ email: "ann@example.com" })).toBe(1);
  });
});

describe("POST /api/auth/login", SLOW, () => {
  it("returns 200 with a token and the public user for correct credentials", async () => {
    await registerUser();

    const res = await login({ email: "  ANN@example.com ", password: PASSWORD });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe("string");
    expectPublicUser(res.body.user, { name: "Ann", email: "ann@example.com" });
    const stored = await storedUser("ann@example.com");
    expectNoPasswordHash(res.body, stored.passwordHash);
  });

  it("gives a wrong password and an unknown email the identical 401", async () => {
    await registerUser();

    const wrongPassword = await login({ email: "ann@example.com", password: "wrong-password" });
    const unknownEmail = await login({ email: "nobody@example.com", password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(INVALID_CREDENTIALS);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it("still runs a bcrypt comparison when the email is unknown", async () => {
    const compare = vi.spyOn(bcrypt, "compare");

    const res = await login({ email: "nobody@example.com", password: PASSWORD });

    expect(res.status).toBe(401);
    expect(compare).toHaveBeenCalledTimes(1);
  });

  it.each([
    { case: "missing password", body: { email: "ann@example.com" }, path: "password" },
    { case: "missing email", body: { password: PASSWORD }, path: "email" },
  ])("returns 400 for $case", async ({ body, path }) => {
    const res = await login(body);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Validation failed");
    expect(res.body.error.details.map((d) => d.path)).toContain(path);
  });
});

describe("GET /api/auth/me", SLOW, () => {
  async function registeredToken() {
    const res = await registerUser();
    return { token: res.body.token, user: res.body.user };
  }

  it("returns the current user without the password hash", async () => {
    const { token, user } = await registeredToken();

    const res = await me(`Bearer ${token}`);

    expect(res.status).toBe(200);
    expectPublicUser(res.body.user, { name: "Ann", email: "ann@example.com" });
    expect(res.body.user.id).toBe(user.id);
    expectNoPasswordHash(res.body);
  });

  it.each([
    { case: "no Authorization header", header: () => undefined },
    { case: "Bearer with no token", header: () => "Bearer" },
    { case: "a non-Bearer scheme", header: (t) => `Basic ${t}` },
    { case: "a malformed token", header: () => "Bearer not.a.jwt" },
    {
      case: "an expired token",
      header: (t, id) => `Bearer ${jwt.sign({ sub: id }, SECRET, { expiresIn: -1 })}`,
    },
    {
      case: "a token signed with HS512",
      header: (t, id) => `Bearer ${jwt.sign({ sub: id }, SECRET, { algorithm: "HS512", expiresIn: "1d" })}`,
    },
    {
      case: "a token signed with the wrong secret",
      header: (t, id) => `Bearer ${jwt.sign({ sub: id }, "wrong-secret", { expiresIn: "1d" })}`,
    },
    {
      case: "a token whose sub is not an ObjectId",
      header: () => `Bearer ${jwt.sign({ sub: "not-an-id" }, SECRET, { expiresIn: "1d" })}`,
    },
    {
      // isValidObjectId would accept this; isObjectIdOrHexString does not
      case: "a token whose sub is a 12-character string",
      header: () => `Bearer ${jwt.sign({ sub: "aaaaaaaaaaaa" }, SECRET, { expiresIn: "1d" })}`,
    },
  ])("returns 401 for $case", async ({ header }) => {
    const { token, user } = await registeredToken();

    const res = await me(header(token, user.id));

    expect(res.status).toBe(401);
    expect(res.body).toEqual(NOT_AUTHENTICATED);
  });

  it("returns 401 for a valid token whose user has been deleted", async () => {
    const { token, user } = await registeredToken();
    await User.deleteOne({ _id: user.id });

    const res = await me(`Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body).toEqual(NOT_AUTHENTICATED);
  });

  it("sends a database error to the error handler as a 500", async () => {
    const { token } = await registeredToken();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(User, "findById").mockRejectedValue(new Error("db down"));

    const res = await me(`Bearer ${token}`);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { message: "Something went wrong" } });
  });
});

describe("token", SLOW, () => {
  it("is HS256, lasts exactly one day and names the user", async () => {
    const res = await registerUser();

    const { header, payload } = jwt.decode(res.body.token, { complete: true });

    expect(header.alg).toBe("HS256");
    expect(payload.exp - payload.iat).toBe(86400);
    expect(payload.sub).toBe(res.body.user.id);
  });
});
