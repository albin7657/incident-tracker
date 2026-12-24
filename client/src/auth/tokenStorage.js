// The login token lives in localStorage so the session survives closing the tab
// (until the server's 1-day expiry).
export const TOKEN_KEY = "incident-tracker.token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}
