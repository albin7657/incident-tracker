import { beforeAll, afterEach, afterAll } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { User } from "../src/models/User.js";
import { Service } from "../src/models/Service.js";

process.env.JWT_SECRET = "test-secret";

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  // Build the unique indexes (email; case-insensitive service name) before any test runs
  await Promise.all([User.init(), Service.init()]);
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
