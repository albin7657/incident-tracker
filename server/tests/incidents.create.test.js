import { describe, it, expect } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { Service } from "../src/models/Service.js";
import { Incident } from "../src/models/Incident.js";
import { signToken } from "../src/utils/token.js";

const NOT_AUTHENTICATED = { error: { message: "Not authenticated" } };
const newId = () => new mongoose.Types.ObjectId().toString();

// The DB is wiped after each test, so every test creates its own user and service.
async function setup() {
  const user = await User.create({ name: "Ann", email: "ann@example.com", passwordHash: "placeholder" });
  const service = await Service.create({ name: "Payments API" });
  return { user, token: signToken(user.id), service };
}

function validBody(service) {
  return { title: "Checkout is failing", description: "Card payments return 500", service: service.id, severity: "high" };
}

const auth = (req, token) => (token === undefined ? req : req.set("Authorization", `Bearer ${token}`));
const createIncident = (token, body) => auth(request(app).post("/api/incidents"), token).send(body);
const getIncident = (token, id) => auth(request(app).get(`/api/incidents/${id}`), token);

function expectNoEmail(body) {
  const json = JSON.stringify(body);
  expect(json).not.toContain("ann@example.com");
  expect(json).not.toContain('"email"');
}

describe("login required", () => {
  it.each([
    { case: "POST /api/incidents", send: (s) => request(app).post("/api/incidents").send(validBody(s)) },
    { case: "GET /api/incidents", send: () => request(app).get("/api/incidents") },
    { case: "GET /api/incidents/:id", send: () => request(app).get(`/api/incidents/${newId()}`) },
  ])("returns 401 for $case without a token or with a malformed one", async ({ send }) => {
    const { service } = await setup();

    for (const res of [await send(service), await send(service).set("Authorization", "Bearer not.a.jwt")]) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual(NOT_AUTHENTICATED);
    }
    expect(await Incident.countDocuments()).toBe(0);
  });
});

describe("POST /api/incidents", () => {
  it("returns 201 with the full incident, trimmed, open, owned by the token user", async () => {
    const { user, token, service } = await setup();

    const res = await createIncident(token, {
      ...validBody(service),
      title: "  Checkout is failing  ",
      description: "  Card payments return 500  ",
    });

    expect(res.status).toBe(201);
    const ann = { id: user.id, name: "Ann" };
    expect(res.body).toEqual({
      incident: {
        id: expect.any(String),
        title: "Checkout is failing",
        description: "Card payments return 500",
        service: { id: service.id, name: "Payments API" },
        severity: "high",
        status: "open",
        createdBy: ann,
        resolvedAt: null,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        timeline: [{ type: "created", message: "Incident created", user: ann, at: expect.any(String) }],
      },
    });
    expect(mongoose.isObjectIdOrHexString(res.body.incident.id)).toBe(true);
    expect(await Incident.countDocuments()).toBe(1);
    expectNoEmail(res.body);
  });

  it("ignores client-supplied status, createdBy, resolvedAt and timeline", async () => {
    const { user, token, service } = await setup();
    const bob = await User.create({ name: "Bob", email: "bob@example.com", passwordHash: "placeholder" });

    const res = await createIncident(token, {
      ...validBody(service),
      status: "resolved",
      createdBy: bob.id,
      resolvedAt: "2000-01-01T00:00:00.000Z",
      timeline: [{ type: "note", message: "forged", user: bob.id }],
    });

    expect(res.status).toBe(201);
    const { incident } = res.body;
    expect(incident).toMatchObject({ status: "open", createdBy: { id: user.id, name: "Ann" }, resolvedAt: null });
    expect(incident.timeline).toHaveLength(1);
    expect(incident.timeline[0]).toMatchObject({ type: "created", user: { id: user.id } });

    const stored = await Incident.findById(incident.id).lean();
    expect(stored.status).toBe("open");
    expect(String(stored.createdBy)).toBe(user.id);
    expect(stored.resolvedAt).toBeNull();
    expect(stored.timeline).toHaveLength(1);
    expect(String(stored.timeline[0].user)).toBe(user.id);
  });

  it.each([
    { case: "title of exactly 5 characters", patch: { title: "a".repeat(5) } },
    { case: "title of exactly 120 characters", patch: { title: "a".repeat(120) } },
    { case: "description of exactly 2000 characters", patch: { description: "a".repeat(2000) } },
  ])("accepts a $case", async ({ patch }) => {
    const { token, service } = await setup();

    const res = await createIncident(token, { ...validBody(service), ...patch });

    expect(res.status).toBe(201);
    expect(res.body.incident).toMatchObject(patch);
  });

  it.each([
    { case: "title too short", patch: { title: "abcd" }, path: "title", message: "Title must be at least 5 characters" },
    { case: "title too long", patch: { title: "a".repeat(121) }, path: "title", message: "Title must be at most 120 characters" },
    { case: "missing title", patch: { title: undefined }, path: "title", message: "Title is required" },
    { case: "blank description", patch: { description: "   " }, path: "description", message: "Description is required" },
    { case: "description too long", patch: { description: "a".repeat(2001) }, path: "description", message: "Description must be at most 2000 characters" },
    { case: "unknown severity", patch: { severity: "urgent" }, path: "severity", message: "Severity must be one of: low, medium, high, critical" },
    { case: "missing severity", patch: { severity: undefined }, path: "severity", message: "Severity is required" },
    { case: "malformed service id", patch: { service: "nope" }, path: "service", message: "Service must be a valid ID" },
    { case: "missing service", patch: { service: undefined }, path: "service", message: "Service is required" },
  ])("returns 400 for $case", async ({ patch, path, message }) => {
    const { token, service } = await setup();

    const res = await createIncident(token, { ...validBody(service), ...patch });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Validation failed");
    expect(res.body.error.details).toContainEqual({ path, message });
    expect(await Incident.countDocuments()).toBe(0);
  });

  it("returns 400 when the service id is valid but does not exist", async () => {
    const { token, service } = await setup();

    const res = await createIncident(token, { ...validBody(service), service: newId() });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { message: "Validation failed", details: [{ path: "service", message: "Service does not exist" }] },
    });
    expect(await Incident.countDocuments()).toBe(0);
  });
});

describe("GET /api/incidents/:id", () => {
  it("returns the same incident the POST returned", async () => {
    const { token, service } = await setup();
    const created = await createIncident(token, validBody(service));
    expect(created.status).toBe(201);

    const res = await getIncident(token, created.body.incident.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ incident: created.body.incident });
    expectNoEmail(res.body);
  });

  it("returns 400 for a malformed id", async () => {
    const { token } = await setup();

    const res = await getIncident(token, "not-an-id");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { message: "Invalid incident ID" } });
  });

  it("returns 404 for an id with no incident", async () => {
    const { token } = await setup();

    const res = await getIncident(token, newId());

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { message: "Incident not found" } });
  });
});
