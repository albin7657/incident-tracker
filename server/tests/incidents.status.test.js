import { describe, it, expect } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { Service } from "../src/models/Service.js";
import { Incident } from "../src/models/Incident.js";
import { signToken } from "../src/utils/token.js";

const { ObjectId } = mongoose.Types;
const BASE = new Date("2026-01-01T00:00:00.000Z");
const STATUSES = ["open", "investigating", "resolved"];
const VALID = new Set(["open>investigating", "investigating>resolved"]);
const PAIRS = STATUSES.flatMap((from) => STATUSES.map((to) => ({ from, to, ok: VALID.has(`${from}>${to}`) })));

// The DB is wiped after each test, so every test creates its own users and service.
// Users created directly (not via /register) to skip bcrypt cost.
const makeUser = (name, email) => User.create({ name, email, passwordHash: "placeholder" });

async function setup() {
  const user = await makeUser("Ann", "ann@example.com");
  const service = await Service.create({ name: "Payments API" });
  return { user, service, token: signToken(user.id) };
}

// Raw doc for Incident.collection.insertOne, which bypasses mongoose timestamps
async function seedIncident(ctx, status = "open") {
  const doc = {
    _id: new ObjectId(),
    title: "Incident 0",
    description: "Something broke",
    service: ctx.service._id,
    severity: "low",
    status,
    createdBy: ctx.user._id,
    resolvedAt: status === "resolved" ? BASE : null,
    timeline: [{ type: "created", message: "Incident created", user: ctx.user._id, at: BASE }],
    createdAt: BASE,
    updatedAt: BASE,
  };
  await Incident.collection.insertOne(doc);
  return doc;
}

const patch = (id, body, token) => {
  const req = request(app).patch(`/api/incidents/${id}/status`);
  if (token) req.set("Authorization", `Bearer ${token}`);
  return req.send(body);
};

const stored = (id) => Incident.findById(id).lean();
const statusChanges = (doc) => doc.timeline.filter((e) => e.type === "status_change");

describe("PATCH /api/incidents/:id/status", () => {
  it.each(PAIRS.filter((p) => p.ok))("allows $from -> $to", async ({ from, to }) => {
    const ctx = await setup();
    const doc = await seedIncident(ctx, from);

    const res = await patch(doc._id, { status: to }, ctx.token);

    expect(res.status).toBe(200);
    const { incident } = res.body;
    expect(incident.status).toBe(to);
    expect(incident.timeline).toHaveLength(doc.timeline.length + 1);
    const last = incident.timeline.at(-1);
    expect(last).toEqual({
      type: "status_change",
      message: `Status changed from ${from} to ${to}`,
      user: { id: ctx.user.id, name: "Ann" },
      at: expect.any(String),
    });
    expect(incident.resolvedAt).toBe(to === "resolved" ? last.at : null);
  });

  it.each(PAIRS.filter((p) => !p.ok))("rejects $from -> $to and leaves it unchanged", async ({ from, to }) => {
    const ctx = await setup();
    const doc = await seedIncident(ctx, from);

    const res = await patch(doc._id, { status: to }, ctx.token);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { message: `Cannot change status from ${from} to ${to}` } });
    const after = await stored(doc._id);
    expect(after.status).toBe(from);
    expect(after.timeline).toHaveLength(doc.timeline.length);
    expect(after.resolvedAt).toEqual(doc.resolvedAt);
  });

  it("walks a new incident from open to resolved through the API", async () => {
    const ctx = await setup();
    const created = await request(app)
      .post("/api/incidents")
      .set("Authorization", `Bearer ${ctx.token}`)
      .send({ title: "Checkout down", description: "500s", service: ctx.service.id, severity: "high" });
    expect(created.status).toBe(201);
    const id = created.body.incident.id;

    expect((await patch(id, { status: "investigating" }, ctx.token)).status).toBe(200);
    const res = await patch(id, { status: "resolved" }, ctx.token);

    expect(res.status).toBe(200);
    expect(res.body.incident.status).toBe("resolved");
    expect(res.body.incident.timeline.map((e) => e.type)).toEqual(["created", "status_change", "status_change"]);
    expect(res.body.incident.resolvedAt).toBe(res.body.incident.timeline.at(-1).at);
  });

  it.each([
    { from: "open", to: "investigating" },
    { from: "investigating", to: "resolved" },
  ])("lets only one of two simultaneous $from -> $to requests win", async ({ from, to }) => {
    const ctx = await setup();
    const bob = await makeUser("Bob", "bob@example.com");
    const doc = await seedIncident(ctx, from);

    const results = await Promise.all([
      patch(doc._id, { status: to }, ctx.token),
      patch(doc._id, { status: to }, signToken(bob.id)),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    const after = await stored(doc._id);
    expect(after.status).toBe(to);
    expect(statusChanges(after)).toHaveLength(1);
    if (to === "resolved") expect(after.resolvedAt).toBeInstanceOf(Date);
  });

  it.each([
    { body: {}, message: "Status is required" },
    { body: { status: "closed" }, message: "Status must be one of: open, investigating, resolved" },
  ])("returns 400 for body $body", async ({ body, message }) => {
    const ctx = await setup();
    const doc = await seedIncident(ctx);

    const res = await patch(doc._id, body, ctx.token);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Validation failed");
    expect(res.body.error.details).toContainEqual({ path: "status", message });
    expect((await stored(doc._id)).status).toBe("open");
  });

  it.each([
    { label: "no token", token: undefined },
    { label: "a malformed token", token: "not.a.jwt" },
  ])("returns 401 with $label", async ({ token }) => {
    const ctx = await setup();
    const doc = await seedIncident(ctx);

    const res = await patch(doc._id, { status: "investigating" }, token);

    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe("Not authenticated");
    expect((await stored(doc._id)).status).toBe("open");
  });

  it.each([
    { id: () => new ObjectId().toString(), code: 404, message: "Incident not found" },
    { id: () => "not-an-id", code: 400, message: "Invalid incident ID" },
  ])("returns $code '$message'", async ({ id, code, message }) => {
    const ctx = await setup();

    const res = await patch(id(), { status: "investigating" }, ctx.token);

    expect(res.status).toBe(code);
    expect(res.body.error.message).toBe(message);
  });

  it("never exposes user emails", async () => {
    const ctx = await setup();
    const doc = await seedIncident(ctx);

    const res = await patch(doc._id, { status: "investigating" }, ctx.token);

    expect(res.status).toBe(200);
    const json = JSON.stringify(res.body);
    expect(json).not.toContain("ann@example.com");
    expect(json).not.toContain('"email"');
  });
});
