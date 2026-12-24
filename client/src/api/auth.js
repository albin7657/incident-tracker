import { api } from "./client.js";

// Each returns { token, user }
export const login = (email, password) => api.post("/auth/login", { email, password });
export const register = (name, email, password) => api.post("/auth/register", { name, email, password });

// Returns { user }
export const me = (options) => api.get("/auth/me", options);
