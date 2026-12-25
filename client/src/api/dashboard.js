import { api } from "./client.js";

// GET /api/dashboard → { total, byStatus, bySeverity, averageResolutionMs }
export const getDashboard = (options) => api.get("/dashboard", options);
