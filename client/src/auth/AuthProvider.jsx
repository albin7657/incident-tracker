import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthContext } from "./authContext.js";
import { TOKEN_KEY, clearToken, getToken, setToken } from "./tokenStorage.js";
import { setUnauthorizedHandler } from "../api/client.js";
import * as authApi from "../api/auth.js";

// Holds the session. It never navigates: the route guards (ProtectedRoute and
// PublicOnlyRoute) redirect based on `status`, so there is one place for each redirect.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState(() => (getToken() ? "loading" : "anonymous"));
  // Kept here, not in navigation state, so ProtectedRoute's redirect can't lose it
  const [sessionExpired, setSessionExpired] = useState(false);
  // Bumped by retry() to run the session check again
  const [attempt, setAttempt] = useState(0);

  // A logged-in request got a 401: the token is no longer valid
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearToken();
      setUser(null);
      setStatus("anonymous");
      setSessionExpired(true);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Another tab logged in, out, or as someone else: all tabs share one token, so follow it.
  // (The storage event only fires in the other tabs, never in the one that made the change.)
  useEffect(() => {
    function handleStorage(event) {
      // key is null when the whole of localStorage was cleared
      if (event.key !== TOKEN_KEY && event.key !== null) return;
      if (!getToken()) {
        // Logged out elsewhere on purpose, so no "session expired" message
        setUser(null);
        setSessionExpired(false);
        setStatus("anonymous");
        return;
      }
      // A new token (maybe a different user): check who it belongs to
      setStatus("loading");
      setAttempt((n) => n + 1);
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  // Restore the session on load (and on retry) with GET /api/auth/me
  useEffect(() => {
    if (!getToken()) return undefined;

    const controller = new AbortController();
    authApi
      .me({ signal: controller.signal })
      .then(({ user: current }) => {
        setUser(current);
        setStatus("authenticated");
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        // A 401 has already been handled by the unauthorized handler.
        // Anything else (server down, 500) keeps the token so an outage doesn't log people out.
        if (err?.status !== 401) setStatus("offline");
      });

    return () => controller.abort();
  }, [attempt]);

  const startSession = useCallback(({ token, user: current }) => {
    setToken(token);
    setUser(current);
    setSessionExpired(false);
    setStatus("authenticated");
  }, []);

  const login = useCallback(
    async (email, password) => startSession(await authApi.login(email, password)),
    [startSession]
  );

  const register = useCallback(
    async (name, email, password) => startSession(await authApi.register(name, email, password)),
    [startSession]
  );

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    setSessionExpired(false);
    setStatus("anonymous");
  }, []);

  const retry = useCallback(() => {
    if (!getToken()) {
      setStatus("anonymous");
      return;
    }
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo(
    () => ({ user, status, sessionExpired, login, register, logout, retry }),
    [user, status, sessionExpired, login, register, logout, retry]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
