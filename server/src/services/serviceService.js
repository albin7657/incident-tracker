import { Service, NAME_COLLATION } from "../models/Service.js";
import { httpError } from "../utils/httpError.js";

const DUPLICATE_KEY = 11000;

const nameTaken = () => httpError(409, "Service name already exists");

// Sorted ignoring case, so "alpha" sits next to "Alpha", not after every capitalised name
export async function listServices() {
  return Service.find().collation(NAME_COLLATION).sort({ name: 1 });
}

export async function createService({ name, description }) {
  if (await Service.exists({ name }).collation(NAME_COLLATION)) throw nameTaken();

  try {
    return await Service.create({ name, description });
  } catch (err) {
    // Two adds of the same name at once: the unique index rejects the second
    if (err?.code === DUPLICATE_KEY) throw nameTaken();
    throw err;
  }
}
