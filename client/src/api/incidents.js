import { api } from "./client.js";

// GET /api/incidents → { incidents, page, limit, total }. Only set values are sent.
export function listIncidents(params = {}, options) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  }
  const qs = query.toString();
  return api.get(`/incidents${qs ? `?${qs}` : ""}`, options);
}

// Each returns { incident } (with its timeline)
export const getIncident = (id, options) => api.get(`/incidents/${encodeURIComponent(id)}`, options);
export const createIncident = (body) => api.post("/incidents", body);
export const changeStatus = (id, status) => api.patch(`/incidents/${encodeURIComponent(id)}/status`, { status });
export const addNote = (id, message) => api.post(`/incidents/${encodeURIComponent(id)}/notes`, { message });
