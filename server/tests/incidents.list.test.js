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
const at = (i) => new Date(BASE.getTime() + i * 60_000);

// The DB is wiped after each test, so every test creates its own user and service.
// User created directly (not via /register) to skip bcrypt cost.
async function setup() {
  const user = await User.create({ name: "Ann", email: "ann@example.com", passwordHash: "placeholder" });
  const service = await Service.create({ name: "Payments API" });
  return { user, service, token: signToken(user.id) };
}

// Raw doc for Incident.collection.insertMany, which bypasses mongoose timestamps
function makeDoc(ctx, { i = 0, createdAt = at(i), status = "open", severity = "low", service = ctx.service, _id } = {}) {
  return {
    _id: _id ?? new ObjectId(),
    title: `Incident ${i}`,
    description: "Something broke",
    service: service._id,
    severity,
    status,
    createdBy: ctx.user._id,
    resolvedAt: null,
    timeline: [{ type: "created", message: "Incident created", user: ctx.user._id, at: createdAt }],
    createdAt,
    updatedAt: createdAt,
  };
}

// n incidents with createdAt = BASE + i minutes, so i = n-1 is the newest
async function seed(ctx, n, overrides = {}) {
  const docs = Array.from({ length: n }, (_, i) => makeDoc(ctx, { i, ...overrides }));
  await Incident.collection.insertMany(docs);
  return docs;
}

function list(token, query = "") {
  return request(app).get(`/api/incidents${query}`).set("Authorization", `Bearer ${token}`);
}

const titles = (res) => res.body.incidents.map((x) => x.title);
const range = (from, to) => Array.from({ length: from - to + 1 }, (_, k) => `Incident ${from - k}`);

describe("GET /api/incidents", () => {
  it("returns newest first with default paging, public fields only", async () => {
    const ctx = await setup();
    await seed(ctx, 3);

    const res = await list(ctx.token);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, limit: 20, total: 3 });
    expect(titles(res)).toEqual(["Incident 2", "Incident 1", "Incident 0"]);
    expect(res.body.incidents[0]).toEqual({
      id: expect.any(String),
      title: "Incident 2",
      description: "Something broke",
      service: { id: ctx.service.id, name: "Payments API" },
      severity: "low",
      status: "open",
      createdBy: { id: ctx.user.id, name: "Ann" },
      resolvedAt: null,
      createdAt: at(2).toISOString(),
      updatedAt: at(2).toISOString(),
    });
    for (const item of res.body.incidents) expect(item).not.toHaveProperty("timeline");
  });

  it("breaks createdAt ties by larger _id first", async () => {
    const ctx = await setup();
    const smaller = ObjectId.createFromTime(1_000);
    const larger = ObjectId.createFromTime(2_000);
    await Incident.collection.insertMany([
      makeDoc(ctx, { i: 1, createdAt: at(0), _id: smaller }),
      makeDoc(ctx, { i: 2, createdAt: at(0), _id: larger }),
    ]);

    const res = await list(ctx.token);

    expect(res.body.incidents.map((x) => x.id)).toEqual([larger.toString(), smaller.toString()]);
  });

  describe("filters", () => {
    async function seedMixed(ctx) {
      const other = await Service.create({ name: "Search" });
      await Incident.collection.insertMany([
        makeDoc(ctx, { i: 0, status: "investigating", severity: "critical" }),
        makeDoc(ctx, { i: 1, status: "investigating", severity: "low" }),
        makeDoc(ctx, { i: 2, status: "open", severity: "critical" }),
        makeDoc(ctx, { i: 3, status: "investigating", severity: "critical", service: other }),
        makeDoc(ctx, { i: 4, status: "resolved", severity: "high" }),
      ]);
      return other;
    }

    it("filters by status", async () => {
      const ctx = await setup();
      await seedMixed(ctx);
      const res = await list(ctx.token, "?status=investigating");
      expect(res.body.total).toBe(3);
      expect(titles(res)).toEqual(["Incident 3", "Incident 1", "Incident 0"]);
    });

    it("filters by severity", async () => {
      const ctx = await setup();
      await seedMixed(ctx);
      const res = await list(ctx.token, "?severity=critical");
      expect(res.body.total).toBe(3);
      expect(titles(res)).toEqual(["Incident 3", "Incident 2", "Incident 0"]);
    });

    it("filters by service", async () => {
      const ctx = await setup();
      const other = await seedMixed(ctx);
      const res = await list(ctx.token, `?service=${other.id}`);
      expect(res.body.total).toBe(1);
      expect(titles(res)).toEqual(["Incident 3"]);
    });

    it("combines filters as an intersection", async () => {
      const ctx = await setup();
      await seedMixed(ctx);
      const res = await list(ctx.token, `?status=investigating&severity=critical&service=${ctx.service.id}`);
      expect(res.body.total).toBe(1);
      expect(titles(res)).toEqual(["Incident 0"]);
    });

    it("treats empty params as unset", async () => {
      const ctx = await setup();
      await seedMixed(ctx);
      const res = await list(ctx.token, "?status=&severity=high");
      expect(res.status).toBe(200);
      expect(titles(res)).toEqual(["Incident 4"]);
    });

    it("ignores a bracketed operator key instead of filtering on it", async () => {
      const ctx = await setup();
      await seedMixed(ctx);
      const res = await list(ctx.token, "?service[$ne]=x");
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(5);
      expect(res.body.incidents).toHaveLength(5);
    });
  });

  describe("pagination", () => {
    it.each([
      { query: "", page: 1, limit: 20, expected: range(24, 5) },
      { query: "?page=2", page: 2, limit: 20, expected: range(4, 0) },
      { query: "?limit=5&page=3", page: 3, limit: 5, expected: range(14, 10) },
      { query: "?limit=100", page: 1, limit: 100, expected: range(24, 0) },
      { query: "?page=99", page: 99, limit: 20, expected: [] },
      { query: "?page=10000&limit=100", page: 10000, limit: 100, expected: [] },
      { query: "?page=&limit=", page: 1, limit: 20, expected: range(24, 5) },
    ])("returns the right slice for '$query'", async ({ query, page, limit, expected }) => {
      const ctx = await setup();
      await seed(ctx, 25);

      const res = await list(ctx.token, query);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ page, limit, total: 25 });
      expect(titles(res)).toEqual(expected);
    });
  });

  it.each([
    { query: "status=closed", path: "status", message: "Status must be one of: open, investigating, resolved" },
    { query: "severity=urgent", path: "severity", message: "Severity must be one of: low, medium, high, critical" },
    { query: "service=nope", path: "service", message: "Service must be a valid ID" },
    { query: "page=0", path: "page", message: "Page must be a whole number from 1 to 10000" },
    { query: "page=10001", path: "page", message: "Page must be a whole number from 1 to 10000" },
    { query: "page=9007199254740991", path: "page", message: "Page must be a whole number from 1 to 10000" },
    { query: "limit=0", path: "limit", message: "Limit must be a whole number from 1 to 100" },
    { query: "limit=101", path: "limit", message: "Limit must be a whole number from 1 to 100" },
    { query: "limit=abc", path: "limit", message: "Limit must be a whole number from 1 to 100" },
    { query: "limit=1.5", path: "limit", message: "Limit must be a whole number from 1 to 100" },
    { query: "status=open&status=resolved", path: "status" },
  ])("returns 400 for ?$query", async ({ query, path, message }) => {
    const ctx = await setup();

    const res = await list(ctx.token, `?${query}`);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Validation failed");
    expect(res.body.error.details).toContainEqual(message ? { path, message } : { path, message: expect.any(String) });
  });

  it("never exposes user emails", async () => {
    const ctx = await setup();
    await seed(ctx, 3);

    const res = await list(ctx.token);

    expect(res.status).toBe(200);
    const json = JSON.stringify(res.body);
    expect(json).not.toContain("ann@example.com");
    expect(json).not.toContain('"email"');
  });
});

describe("Incident indexes", () => {
  it("has an index for the list sort and one per filter, each ending in the sort", async () => {
    // Compared as ordered entries: field order matters in an index, but toEqual ignores key order
    const ordered = (key) => JSON.stringify(Object.entries(key));
    const keys = (await Incident.collection.indexes()).map((index) => ordered(index.key));

    expect(keys).toEqual(
      expect.arrayContaining(
        [
          { createdAt: -1, _id: -1 },
          { status: 1, createdAt: -1, _id: -1 },
          { severity: 1, createdAt: -1, _id: -1 },
          { service: 1, createdAt: -1, _id: -1 },
        ].map(ordered)
      )
    );
  });
});
