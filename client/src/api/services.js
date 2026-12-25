import { api } from "./client.js";

// GET /api/services → { services }, sorted by name by the server
export const listServices = (options) => api.get("/services", options);

// POST /api/services → { service }; 409 when the name already exists (ignoring case)
export const createService = (body) => api.post("/services", body);
