import { beforeAll, afterEach, afterAll } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { User } from "../src/models/User.js";
import { Service } from "../src/models/Service.js";
import { Incident } from "../src/models/Incident.js";

process.env.JWT_SECRET = "test-secret";

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  // Build every index (unique email, case-insensitive service name, incident list) before any test runs
  await Promise.all([User.init(), Service.init(), Incident.init()]);
});

afterEach(async () => {
  // deleteMany keeps the collections, so their indexes survive
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
