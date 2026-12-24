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
const HOUR = 3_600_000;
const after = (ms, from = BASE) => new Date(from.getTime() + ms);

// The DB is wiped after each test, so every test creates its own user and service.
// User created directly (not via /register) to skip bcrypt cost.
async function setup() {
  const user = await User.create({ name: "Ann", email: "ann@example.com", passwordHash: "placeholder" });
  const service = await Service.create({ name: "Payments API" });
  return { user, service, token: signToken(user.id) };
}

// Raw doc for Incident.collection.insertMany, which bypasses mongoose timestamps and defaults.
// noResolvedAt: true leaves the resolvedAt field out entirely (not null).
function doc(ctx, { status = "open", severity = "low", createdAt = BASE, resolvedAt = null, noResolvedAt = false } = {}) {
  const d = {
    _id: new ObjectId(),
    title: "Incident title",
    description: "Something broke",
    service: ctx.service._id,
    severity,
    status,
    createdBy: ctx.user._id,
    resolvedAt,
    timeline: [{ type: "created", message: "Incident created", user: ctx.user._id, at: createdAt }],
    createdAt,
    updatedAt: createdAt,
  };
  if (noResolvedAt) delete d.resolvedAt;
  return d;
}

// A resolved incident created at createdAt that took durationMs to resolve
const resolved = (ctx, durationMs, { createdAt = BASE, severity = "low" } = {}) =>
  doc(ctx, { status: "resolved", severity, createdAt, resolvedAt: after(durationMs, createdAt) });

const insert = (docs) => Incident.collection.insertMany(docs);

function dashboard(token) {
  const req = request(app).get("/api/dashboard");
  return token === undefined ? req : req.set("Authorization", `Bearer ${token}`);
}

const sum = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);

describe("GET /api/dashboard", () => {
  it.each([
    { name: "no token", token: undefined },
    { name: "an invalid token", token: "not.a.jwt" },
  ])("returns 401 with $name", async ({ token }) => {
    const res = await dashboard(token);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { message: "Not authenticated" } });
  });

  it("returns all zeros and a null average for an empty database", async () => {
    const ctx = await setup();

    const res = await dashboard(ctx.token);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total: 0,
      byStatus: { open: 0, investigating: 0, resolved: 0 },
      bySeverity: { low: 0, medium: 0, high: 0, critical: 0 },
      averageResolutionMs: null,
    });
  });

  it("counts mixed incidents by status and severity, with every key present", async () => {
    const ctx = await setup();
    await insert([
      doc(ctx, { status: "open", severity: "low" }),
      doc(ctx, { status: "open", severity: "low" }),
      doc(ctx, { status: "open", severity: "high" }),
      doc(ctx, { status: "investigating", severity: "critical" }),
      doc(ctx, { status: "investigating", severity: "high" }),
      resolved(ctx, HOUR, { severity: "low" }),
    ]);

    const res = await dashboard(ctx.token);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total: 6,
      byStatus: { open: 3, investigating: 2, resolved: 1 },
      bySeverity: { low: 3, medium: 0, high: 2, critical: 1 },
      averageResolutionMs: HOUR,
    });
    expect(sum(res.body.byStatus)).toBe(res.body.total);
    expect(sum(res.body.bySeverity)).toBe(res.body.total);
  });

  describe("averageResolutionMs", () => {
    it.each([
      { name: "averages 1h and 3h to 2h", durations: [HOUR, 3 * HOUR], expected: 2 * HOUR },
      { name: "rounds 1500.5 ms up to 1501", durations: [1000, 2001], expected: 1501 },
    ])("$name", async ({ durations, expected }) => {
      const ctx = await setup();
      await insert(durations.map((ms, i) => resolved(ctx, ms, { createdAt: after(i * HOUR) })));

      const res = await dashboard(ctx.token);

      expect(res.status).toBe(200);
      expect(res.body.averageResolutionMs).toBe(expected);
      expect(res.body.byStatus.resolved).toBe(durations.length);
    });

    it("ignores open and investigating incidents, however old", async () => {
      const ctx = await setup();
      const older = after(-30 * 24 * HOUR);
      await insert([
        resolved(ctx, HOUR),
        resolved(ctx, 3 * HOUR, { createdAt: after(HOUR) }),
        doc(ctx, { status: "open", createdAt: older }),
        doc(ctx, { status: "open", createdAt: after(-HOUR) }),
        doc(ctx, { status: "investigating", createdAt: older }),
      ]);

      const res = await dashboard(ctx.token);

      expect(res.body.total).toBe(5);
      expect(res.body.byStatus).toEqual({ open: 2, investigating: 1, resolved: 2 });
      expect(res.body.averageResolutionMs).toBe(2 * HOUR);
    });

    it("is null when nothing is resolved, while counts are still correct", async () => {
      const ctx = await setup();
      await insert([
        doc(ctx, { status: "open", severity: "medium" }),
        doc(ctx, { status: "investigating", severity: "critical" }),
        doc(ctx, { status: "investigating", severity: "medium" }),
      ]);

      const res = await dashboard(ctx.token);

      expect(res.body).toEqual({
        total: 3,
        byStatus: { open: 1, investigating: 2, resolved: 0 },
        bySeverity: { low: 0, medium: 2, high: 0, critical: 1 },
        averageResolutionMs: null,
      });
    });

    it("is null (not 0) when the only resolved incident has no resolvedAt field", async () => {
      const ctx = await setup();
      await insert([doc(ctx, { status: "resolved", noResolvedAt: true })]);

      const res = await dashboard(ctx.token);

      expect(res.status).toBe(200);
      expect(res.body.byStatus.resolved).toBe(1);
      expect(res.body.averageResolutionMs).toBeNull();
    });
  });
});
