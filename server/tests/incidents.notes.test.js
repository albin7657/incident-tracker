import { describe, it, expect } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { Service } from "../src/models/Service.js";
import { Incident } from "../src/models/Incident.js";
import { signToken } from "../src/utils/token.js";

const { ObjectId } = mongoose.Types;
const CREATED_AT = new Date("2026-01-01T00:00:00.000Z");
const RESOLVED_AT = new Date("2026-01-01T01:00:00.000Z");

// The DB is wiped after each test, so every test creates its own user, service and incident.
// User created directly (not via /register) to skip bcrypt cost.
async function setup({ status = "investigating" } = {}) {
  const user = await User.create({ name: "Ann", email: "ann@example.com", passwordHash: "placeholder" });
  const service = await Service.create({ name: "Payments API" });
  const doc = {
    _id: new ObjectId(),
    title: "Incident 0",
    description: "Something broke",
    service: service._id,
    severity: "high",
    status,
    createdBy: user._id,
    resolvedAt: status === "resolved" ? RESOLVED_AT : null,
    timeline: [{ type: "created", message: "Incident created", user: user._id, at: CREATED_AT }],
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  };
  await Incident.collection.insertOne(doc);
  return { user, service, doc, id: doc._id.toString(), token: signToken(user.id) };
}

function addNote(token, id, body) {
  const req = request(app).post(`/api/incidents/${id}/notes`);
  if (token) req.set("Authorization", `Bearer ${token}`);
  return req.send(body);
}

const storedTimeline = async (id) => (await Incident.findById(id).lean()).timeline;
const lastEntry = (res) => res.body.incident.timeline.at(-1);

describe("POST /api/incidents/:id/notes", () => {
  it("appends a trimmed note by the logged-in user and leaves status alone", async () => {
    const ctx = await setup();

    const res = await addNote(ctx.token, ctx.id, { message: "  Disk filled up  " });

    expect(res.status).toBe(201);
    const { incident } = res.body;
    expect(incident.id).toBe(ctx.id);
    expect(incident.timeline).toHaveLength(2);
    expect(incident.timeline[0]).toEqual({
      type: "created",
      message: "Incident created",
      user: { id: ctx.user.id, name: "Ann" },
      at: CREATED_AT.toISOString(),
    });
    expect(lastEntry(res)).toEqual({
      type: "note",
      message: "Disk filled up",
      user: { id: ctx.user.id, name: "Ann" },
      at: expect.any(String),
    });
    expect(incident.status).toBe("investigating");
    expect(incident.resolvedAt).toBeNull();
  });

  it.each([
    { label: "1 character", message: "x" },
    { label: "1000 characters", message: "a".repeat(1000) },
  ])("accepts a message of $label", async ({ message }) => {
    const ctx = await setup();

    const res = await addNote(ctx.token, ctx.id, { message });

    expect(res.status).toBe(201);
    expect(lastEntry(res).message).toBe(message);
  });

  it.each([
    { label: "missing", body: {}, error: "Message is required" },
    { label: "whitespace only", body: { message: "   " }, error: "Message is required" },
    { label: "1001 characters", body: { message: "a".repeat(1001) }, error: "Message must be at most 1000 characters" },
    { label: "a number", body: { message: 123 }, error: "Message must be a string" },
  ])("returns 400 when message is $label", async ({ body, error }) => {
    const ctx = await setup();

    const res = await addNote(ctx.token, ctx.id, body);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Validation failed");
    expect(res.body.error.details).toContainEqual({ path: "message", message: error });
    expect(await storedTimeline(ctx.id)).toHaveLength(1);
  });

  it("ignores forged type and user fields", async () => {
    const ctx = await setup();
    const bob = await User.create({ name: "Bob", email: "bob@example.com", passwordHash: "placeholder" });

    const res = await addNote(ctx.token, ctx.id, { message: "hi", type: "status_change", user: bob.id });

    expect(res.status).toBe(201);
    expect(lastEntry(res)).toMatchObject({ type: "note", message: "hi", user: { id: ctx.user.id, name: "Ann" } });
  });

  it("allows notes on a resolved incident without reopening it", async () => {
    const ctx = await setup({ status: "resolved" });

    const res = await addNote(ctx.token, ctx.id, { message: "Postmortem scheduled" });

    expect(res.status).toBe(201);
    expect(res.body.incident.status).toBe("resolved");
    expect(res.body.incident.resolvedAt).toBe(RESOLVED_AT.toISOString());
    expect(lastEntry(res)).toMatchObject({ type: "note", message: "Postmortem scheduled" });
  });

  it("keeps every note when several are added at the same time", async () => {
    const ctx = await setup();
    const messages = Array.from({ length: 5 }, (_, i) => `note ${i}`);

    const results = await Promise.all(messages.map((message) => addNote(ctx.token, ctx.id, { message })));

    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    const timeline = await storedTimeline(ctx.id);
    expect(timeline).toHaveLength(6);
    expect(timeline[0]).toMatchObject({ type: "created", message: "Incident created" });
    const notes = timeline.filter((e) => e.type === "note").map((e) => e.message);
    expect(notes.sort()).toEqual(messages);
  });

  it.each([
    { label: "no token", token: null },
    { label: "a malformed token", token: "not.a.jwt" },
  ])("returns 401 with $label", async ({ token }) => {
    const ctx = await setup();

    const res = await addNote(token, ctx.id, { message: "hi" });

    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe("Not authenticated");
    expect(await storedTimeline(ctx.id)).toHaveLength(1);
  });

  it("returns 404 for an incident that does not exist", async () => {
    const ctx = await setup();

    const res = await addNote(ctx.token, new ObjectId().toString(), { message: "hi" });

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe("Incident not found");
  });

  it("returns 400 for an invalid incident ID", async () => {
    const ctx = await setup();

    const res = await addNote(ctx.token, "not-an-id", { message: "hi" });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Invalid incident ID");
  });

  it("never exposes user emails", async () => {
    const ctx = await setup();

    const res = await addNote(ctx.token, ctx.id, { message: "hi" });

    expect(res.status).toBe(201);
    const json = JSON.stringify(res.body);
    expect(json).not.toContain("ann@example.com");
    expect(json).not.toContain('"email"');
  });
});
