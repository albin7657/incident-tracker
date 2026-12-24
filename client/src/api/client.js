import { getToken } from "../auth/tokenStorage.js";

// The server's address without /api; a trailing slash is dropped so paths never get "//"
const BASE_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

// An error in the server's format: { error: { message, details?: [{ path, message }] } }.
// status 0 means the server could not be reached.
export class ApiError extends Error {
  constructor(status, message, details = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = Array.isArray(details) ? details : [];
  }

  // { [path]: message }, keeping the first message for each field
  fieldErrors() {
    const errors = {};
    for (const { path, message } of this.details) {
      if (path && !(path in errors)) errors[path] = message;
    }
    return errors;
  }
}

let onUnauthorized = null;

// AuthContext registers what to do when a logged-in request gets a 401
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

async function readJson(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function apiRequest(path, { method = "GET", body, signal } = {}) {
  const token = getToken();
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${BASE_URL}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new ApiError(0, "Can't reach the server");
  }

  const data = await readJson(response);
  if (response.ok) return data;

  const error = new ApiError(
    response.status,
    data?.error?.message || "Something went wrong",
    data?.error?.details
  );

  // Only a request that carried a token means "your session is no longer valid".
  // A failed login sends no token, so it never logs anyone out. A slow request sent
  // with an older token must not end a session started since, hence the token check.
  if (response.status === 401 && token && token === getToken() && onUnauthorized) onUnauthorized();

  throw error;
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: "GET" }),
  post: (path, body, options) => apiRequest(path, { ...options, method: "POST", body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: "PATCH", body }),
};
