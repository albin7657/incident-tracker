import { describe, it, expect } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { Service } from "../src/models/Service.js";
import { signToken } from "../src/utils/token.js";

const NOT_AUTHENTICATED = { error: { message: "Not authenticated" } };
const NAME_TAKEN = { error: { message: "Service name already exists" } };

// The DB is wiped after each test, so every test creates its own user.
// Created directly (not via /register) to skip bcrypt cost.
async function authToken() {
  const user = await User.create({ name: "Ann", email: "ann@example.com", passwordHash: "placeholder" });
  return signToken(user.id);
}

function addService(token, body) {
  const req = request(app).post("/api/services");
  return (token === undefined ? req : req.set("Authorization", `Bearer ${token}`)).send(body);
}

function listServices(token) {
  const req = request(app).get("/api/services");
  return token === undefined ? req : req.set("Authorization", `Bearer ${token}`);
}

function expectPublicService(service, { name, description }) {
  expect(service).toMatchObject({
    id: expect.any(String),
    name,
    description,
    createdAt: expect.any(String),
    updatedAt: expect.any(String),
  });
  expect(service).not.toHaveProperty("_id");
  expect(service).not.toHaveProperty("__v");
  expect(mongoose.isObjectIdOrHexString(service.id)).toBe(true);
}

describe("login required", () => {
  it("returns 401 for GET without a token", async () => {
    const res = await listServices();

    expect(res.status).toBe(401);
    expect(res.body).toEqual(NOT_AUTHENTICATED);
  });

  it("returns 401 for POST without a token and creates nothing", async () => {
    const res = await addService(undefined, { name: "Payments API" });

    expect(res.status).toBe(401);
    expect(res.body).toEqual(NOT_AUTHENTICATED);
    expect(await Service.countDocuments()).toBe(0);
  });

  it.each([
    { case: "GET", send: () => request(app).get("/api/services") },
    { case: "POST", send: () => request(app).post("/api/services").send({ name: "Payments API" }) },
  ])("returns 401 for $case with a malformed token", async ({ send }) => {
    const res = await send().set("Authorization", "Bearer not.a.jwt");

    expect(res.status).toBe(401);
    expect(res.body).toEqual(NOT_AUTHENTICATED);
    expect(await Service.countDocuments()).toBe(0);
  });
});

describe("POST /api/services", () => {
  it("returns 201 with the public service", async () => {
    const token = await authToken();

    const res = await addService(token, { name: "Payments API", description: "Handles card payments" });

    expect(res.status).toBe(201);
    expectPublicService(res.body.service, { name: "Payments API", description: "Handles card payments" });
    expect(await Service.countDocuments()).toBe(1);
  });

  it("trims name and description", async () => {
    const token = await authToken();

    const res = await addService(token, { name: "  Payments API  ", description: "  Cards  " });

    expect(res.status).toBe(201);
    expect(res.body.service).toMatchObject({ name: "Payments API", description: "Cards" });
    const stored = await Service.findById(res.body.service.id).lean();
    expect(stored).toMatchObject({ name: "Payments API", description: "Cards" });
  });

  it("defaults an omitted description to an empty string", async () => {
    const token = await authToken();

    const res = await addService(token, { name: "Payments API" });

    expect(res.status).toBe(201);
    expect(res.body.service.description).toBe("");
  });

  it("ignores client-supplied _id and createdAt", async () => {
    const token = await authToken();
    const forgedId = new mongoose.Types.ObjectId().toString();
    const forgedCreatedAt = "2000-01-01T00:00:00.000Z";

    const res = await addService(token, { name: "Payments API", _id: forgedId, createdAt: forgedCreatedAt });

    expect(res.status).toBe(201);
    expect(res.body.service.id).not.toBe(forgedId);
    expect(res.body.service.createdAt).not.toBe(forgedCreatedAt);
    expect(await Service.exists({ _id: forgedId })).toBeNull();
  });

  it("accepts a 100-character name", async () => {
    const token = await authToken();
    const name = "a".repeat(100);

    const res = await addService(token, { name });

    expect(res.status).toBe(201);
    expect(res.body.service.name).toBe(name);
  });

  it.each([
    { case: "missing name", body: {}, path: "name", message: "Name is required" },
    { case: "blank name", body: { name: "   " }, path: "name", message: "Name is required" },
    {
      case: "name longer than 100 characters",
      body: { name: "a".repeat(101) },
      path: "name",
      message: "Name must be at most 100 characters",
    },
    {
      case: "description longer than 500 characters",
      body: { name: "Payments API", description: "a".repeat(501) },
      path: "description",
      message: "Description must be at most 500 characters",
    },
    { case: "name as a number", body: { name: 123 }, path: "name", message: "Name must be a string" },
    {
      case: "description as a number",
      body: { name: "Payments API", description: 123 },
      path: "description",
      message: "Description must be a string",
    },
  ])("returns 400 for $case", async ({ body, path, message }) => {
    const token = await authToken();

    const res = await addService(token, body);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Validation failed");
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details).toContainEqual({ path, message });
    expect(await Service.countDocuments()).toBe(0);
  });

  describe("duplicate names", () => {
    it.each([
      { case: "the exact same name", duplicate: "Payments API" },
      { case: "a name differing only in case", duplicate: "payments api" },
      { case: "a name differing only in surrounding whitespace", duplicate: "  Payments API  " },
    ])("returns 409 for $case", async ({ duplicate }) => {
      const token = await authToken();
      expect((await addService(token, { name: "Payments API" })).status).toBe(201);

      const res = await addService(token, { name: duplicate });

      expect(res.status).toBe(409);
      expect(res.body).toEqual(NAME_TAKEN);
      const docs = await Service.find({}).lean();
      expect(docs).toHaveLength(1);
      expect(docs[0].name).toBe("Payments API");
    });

    it("lets only one of two concurrent adds of the same name (any case) succeed", async () => {
      const token = await authToken();

      const [a, b] = await Promise.all([
        addService(token, { name: "Payments API" }),
        addService(token, { name: "payments api" }),
      ]);

      expect([a.status, b.status].sort((x, y) => x - y)).toEqual([201, 409]);
      const loser = a.status === 409 ? a : b;
      expect(loser.body).toEqual(NAME_TAKEN);
      expect(await Service.countDocuments()).toBe(1);
    });

    it("treats accented names as distinct", async () => {
      const token = await authToken();

      expect((await addService(token, { name: "Cafe" })).status).toBe(201);
      expect((await addService(token, { name: "Café" })).status).toBe(201);
      expect(await Service.countDocuments()).toBe(2);
    });
  });
});

describe("GET /api/services", () => {
  it("returns an empty list when there are no services", async () => {
    const token = await authToken();

    const res = await listServices(token);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ services: [] });
  });

  it("returns services sorted by name ignoring case, without _id or __v", async () => {
    const token = await authToken();
    for (const name of ["beta", "Alpha", "gamma"]) {
      expect((await addService(token, { name })).status).toBe(201);
    }

    const res = await listServices(token);

    expect(res.status).toBe(200);
    expect(res.body.services.map((s) => s.name)).toEqual(["Alpha", "beta", "gamma"]);
    for (const service of res.body.services) {
      expectPublicService(service, { name: service.name, description: "" });
    }
  });
});
